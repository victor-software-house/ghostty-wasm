import type { LibGhosttyVtExports, RgbColor } from '@/abi';
import { GhosttyResult } from '@/generated/enums';
import type { GhosttyVtFunctions } from '@/generated/functions';
import { bindGhosttyVtFunctions } from '@/generated/functions';

export type WasmSource =
	| URL
	| string
	| Response
	| ArrayBuffer
	| ArrayBufferView<ArrayBuffer>
	| WebAssembly.Module;

export interface LoadGhosttyVtOptions {
	readonly log?: (ptr: number, len: number) => void;
}

function objectTag(value: unknown): string {
	return Object.prototype.toString.call(value);
}

function isWasmMemory(value: unknown): value is WebAssembly.Memory {
	return (
		typeof value === 'object' &&
		value !== null &&
		'buffer' in value &&
		objectTag(value.buffer) === '[object ArrayBuffer]'
	);
}

function isWasmTable(value: unknown): value is WebAssembly.Table {
	return objectTag(value) === '[object WebAssembly.Table]';
}

function isWasmGlobal(value: unknown): value is WebAssembly.Global {
	return objectTag(value) === '[object WebAssembly.Global]';
}

function isWasmModule(value: WasmSource): value is WebAssembly.Module {
	return objectTag(value) === '[object WebAssembly.Module]';
}

function isBufferSource(value: WasmSource): value is BufferSource {
	return objectTag(value) === '[object ArrayBuffer]' || ArrayBuffer.isView(value);
}

function isResponse(value: WasmSource): value is Response {
	return (
		typeof value === 'object' &&
		'ok' in value &&
		'arrayBuffer' in value &&
		typeof value.arrayBuffer === 'function'
	);
}

function isUrl(value: WasmSource): value is URL {
	return (
		typeof value === 'object' &&
		'href' in value &&
		'protocol' in value &&
		typeof value.href === 'string' &&
		typeof value.protocol === 'string'
	);
}

/** Whether `value` is a function that takes `arity` parameters. */
function isWasmFunction<F>(value: unknown, arity: number): value is F {
	return typeof value === 'function' && value.length === arity;
}

/** Checks each export and its parameter count, then returns the typed exports. */
export function extractGhosttyVtExports(raw: WebAssembly.Exports): LibGhosttyVtExports {
	const memory = raw['memory'];
	if (!isWasmMemory(memory)) {
		throw new Error('ghostty-vt.wasm missing memory export');
	}
	const table = raw['__indirect_function_table'];
	if (!isWasmTable(table)) {
		throw new Error('ghostty-vt.wasm missing __indirect_function_table export');
	}
	const stackPointer = raw['__stack_pointer'];
	if (!isWasmGlobal(stackPointer)) {
		throw new Error('ghostty-vt.wasm missing __stack_pointer export');
	}
	const functions = bindGhosttyVtFunctions(
		<K extends keyof GhosttyVtFunctions>(name: K, arity: number) => {
			const fn = raw[name];
			if (!isWasmFunction<GhosttyVtFunctions[K]>(fn, arity)) {
				throw new Error(`ghostty-vt.wasm missing export ${name} with ${String(arity)} parameters`);
			}
			return fn;
		},
	);
	return { ...functions, memory, __stack_pointer: stackPointer, __indirect_function_table: table };
}

async function instantiateResponse(
	response: Response,
	imports: WebAssembly.Imports,
): Promise<WebAssembly.WebAssemblyInstantiatedSource> {
	if (!response.ok) {
		throw new Error(`Failed to fetch ghostty-vt.wasm (HTTP ${String(response.status)})`);
	}
	if (typeof WebAssembly.instantiateStreaming === 'function') {
		try {
			return await WebAssembly.instantiateStreaming(response.clone(), imports);
		} catch {
			return await WebAssembly.instantiate(await response.arrayBuffer(), imports);
		}
	}
	return await WebAssembly.instantiate(await response.arrayBuffer(), imports);
}

async function readLocalFileUrl(url: URL): Promise<ArrayBuffer> {
	if (typeof Bun !== 'undefined') {
		return await Bun.file(url).arrayBuffer();
	}
	const resp = await fetch(url);
	if (!resp.ok) {
		throw new Error(`Failed to load ${url.href} (HTTP ${String(resp.status)})`);
	}
	return await resp.arrayBuffer();
}

function cwdBaseUrl(cwd: string): string {
	const normalized = cwd.replaceAll('\\', '/');
	const encoded = normalized
		.split('/')
		.map((segment, index) =>
			index === 0 && /^[A-Za-z]:$/.test(segment) ? segment : encodeURIComponent(segment),
		)
		.join('/');
	const prefix = encoded.startsWith('/') ? 'file://' : 'file:///';
	const suffix = encoded.endsWith('/') ? '' : '/';
	return `${prefix}${encoded}${suffix}`;
}

function resolveStringSource(source: string): URL {
	if (typeof location !== 'undefined' && typeof location.href === 'string') {
		return new URL(source, location.href);
	}
	if (typeof process !== 'undefined' && typeof process.cwd === 'function') {
		return new URL(source, cwdBaseUrl(process.cwd()));
	}
	return new URL(source);
}

/**
 * Load `libghostty-vt` from a URL, `Response`, bytes, or `WebAssembly.Module`.
 * Does not reference either bundled wasm URL.
 */
export async function instantiateGhosttyVt(
	source: WasmSource,
	options?: LoadGhosttyVtOptions,
): Promise<LibGhosttyVtExports> {
	const imports: WebAssembly.Imports = {
		env: {
			log: options?.log ?? (() => undefined),
		},
	};
	if (typeof source === 'string' || isUrl(source)) {
		const url = typeof source === 'string' ? resolveStringSource(source) : source;
		if (url.protocol === 'file:') {
			const bytes = await readLocalFileUrl(url);
			const result = await WebAssembly.instantiate(bytes, imports);
			return extractGhosttyVtExports(result.instance.exports);
		}
		const result = await instantiateResponse(await fetch(url), imports);
		return extractGhosttyVtExports(result.instance.exports);
	}
	if (isResponse(source)) {
		const result = await instantiateResponse(source, imports);
		return extractGhosttyVtExports(result.instance.exports);
	}
	if (isBufferSource(source)) {
		const module = await WebAssembly.compile(source);
		const instance = await WebAssembly.instantiate(module, imports);
		return extractGhosttyVtExports(instance.exports);
	}
	if (isWasmModule(source)) {
		const instance = await WebAssembly.instantiate(source, imports);
		return extractGhosttyVtExports(instance.exports);
	}
	throw new TypeError('Unsupported WebAssembly source');
}

export function parseHexRgb(hex: string): RgbColor {
	const clean = hex.trim().replace(/^#/, '');
	if (clean.length === 6) {
		const num = Number.parseInt(clean, 16);
		if (Number.isFinite(num)) {
			return { r: (num >> 16) & 0xff, g: (num >> 8) & 0xff, b: num & 0xff };
		}
	}
	return { r: 13, g: 17, b: 23 };
}

export function allocOpaqueHandle(
	api: LibGhosttyVtExports,
	init: (slotPtr: number) => number,
): number {
	const slot = api.ghostty_wasm_alloc_opaque();
	const rc = init(slot);
	const handle = api.ghostty_wasm_take_opaque(slot);
	api.ghostty_wasm_free_opaque(slot);
	if (rc !== GhosttyResult.SUCCESS || handle === 0) {
		throw new Error(`libghostty-vt handle allocation failed (rc=${String(rc)})`);
	}
	return handle;
}
