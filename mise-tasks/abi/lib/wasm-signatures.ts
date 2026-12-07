/**
 * Reads the signature of every function a wasm module exports.
 *
 * `WebAssembly.Module.exports()` names the exports but not their value types,
 * so this reads the type, import, function and export sections of the binary.
 */

import { match } from 'ts-pattern';

export type WasmValue = 'i32' | 'i64' | 'f32' | 'f64';

export interface WasmSignature {
	readonly params: ReadonlyArray<WasmValue>;
	readonly result: WasmValue | null;
}

const VALUE_TYPES: ReadonlyMap<number, WasmValue> = new Map([
	[0x7f, 'i32'],
	[0x7e, 'i64'],
	[0x7d, 'f32'],
	[0x7c, 'f64'],
]);

const SECTION = { type: 1, import: 2, function: 3, export: 7 } as const;

const EXTERNAL = { function: 0, table: 1, memory: 2, global: 3 } as const;

const HEADER_BYTES = 8;

class ByteReader {
	readonly #bytes: Uint8Array;
	#at = 0;

	constructor(bytes: Uint8Array) {
		this.#bytes = bytes;
	}

	get done(): boolean {
		return this.#at >= this.#bytes.length;
	}

	byte(): number {
		const value = this.#bytes[this.#at];
		if (value === undefined) {
			throw new RangeError('the wasm module ends inside a section');
		}
		this.#at += 1;
		return value;
	}

	/** An unsigned LEB128 integer. */
	u32(): number {
		const next = this.byte();
		const low = next & 0x7f;
		return (next & 0x80) === 0 ? low : low + this.u32() * 0x80;
	}

	bytes(length: number): Uint8Array {
		const slice = this.#bytes.subarray(this.#at, this.#at + length);
		this.#at += length;
		return slice;
	}

	name(): string {
		return new TextDecoder().decode(this.bytes(this.u32()));
	}

	value(): WasmValue {
		const code = this.byte();
		const value = VALUE_TYPES.get(code);
		if (value === undefined) {
			throw new TypeError(`unknown wasm value type 0x${code.toString(16)}`);
		}
		return value;
	}

	limits(): void {
		const hasMaximum = (this.byte() & 1) !== 0;
		this.u32();
		if (hasMaximum) {
			this.u32();
		}
	}

	vector<T>(read: (reader: ByteReader) => T): Array<T> {
		return Array.from({ length: this.u32() }, () => read(this));
	}
}

function functionType(reader: ByteReader): WasmSignature {
	reader.byte();
	const params = reader.vector((r) => r.value());
	const [result = null] = reader.vector((r) => r.value());
	return { params, result };
}

/** Whether an import is a function, after reading past it. */
function importsFunction(reader: ByteReader): boolean {
	reader.name();
	reader.name();
	return match(reader.byte())
		.with(EXTERNAL.function, () => {
			reader.u32();
			return true;
		})
		.with(EXTERNAL.table, () => {
			reader.byte();
			reader.limits();
			return false;
		})
		.with(EXTERNAL.memory, () => {
			reader.limits();
			return false;
		})
		.with(EXTERNAL.global, () => {
			reader.bytes(2);
			return false;
		})
		.otherwise((kind) => {
			throw new TypeError(`unknown import kind ${String(kind)}`);
		});
}

function sections(bytes: Uint8Array): ReadonlyMap<number, ByteReader> {
	const module = new ByteReader(bytes.subarray(HEADER_BYTES));
	const found = new Map<number, ByteReader>();
	while (!module.done) {
		const id = module.byte();
		found.set(id, new ByteReader(module.bytes(module.u32())));
	}
	return found;
}

/** Every exported function, by name in sorted order, with its wasm signature. */
export function exportedSignatures(bytes: Uint8Array): ReadonlyMap<string, WasmSignature> {
	const found = sections(bytes);
	const read = <T>(id: number, item: (reader: ByteReader) => T): Array<T> =>
		found.get(id)?.vector(item) ?? [];
	const types = read(SECTION.type, functionType);
	const imported = read(SECTION.import, importsFunction).filter(Boolean).length;
	const functions = read(SECTION.function, (r) => r.u32());
	const exports = read(SECTION.export, (r) => ({ name: r.name(), kind: r.byte(), index: r.u32() }));
	return new Map(
		exports
			.filter(({ kind }) => kind === EXTERNAL.function)
			.toSorted((a, b) => a.name.localeCompare(b.name))
			.map(({ name, index }) => {
				const signature = types[functions[index - imported] ?? -1];
				if (signature === undefined) {
					throw new RangeError(`no type for the export ${name}`);
				}
				return [name, signature];
			}),
	);
}
