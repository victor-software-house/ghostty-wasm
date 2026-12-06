import type { LibGhosttyVtExports, RgbColor } from '@/abi';
import { GHOSTTY_SUCCESS } from '@/abi';

/** URL pointing to the default `ReleaseFast` `ghostty-vt.wasm` binary relative to this module. */
export const wasmUrl: URL = new URL('../wasm/ghostty-vt.wasm', import.meta.url);

/** URL pointing to the `ReleaseSmall` `ghostty-vt-small.wasm` binary relative to this module. */
export const smallWasmUrl: URL = new URL('../wasm/ghostty-vt-small.wasm', import.meta.url);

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

function isWasmModule(value: WasmSource): value is WebAssembly.Module {
	return objectTag(value) === '[object WebAssembly.Module]';
}

function isArrayBuffer(value: WasmSource): value is ArrayBuffer {
	return objectTag(value) === '[object ArrayBuffer]';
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

function isWasmFn(value: unknown): value is (...args: ReadonlyArray<number>) => number {
	return typeof value === 'function';
}

export function extractGhosttyVtExports(raw: WebAssembly.Exports): LibGhosttyVtExports {
	const memory = raw['memory'];
	if (!isWasmMemory(memory)) {
		throw new Error('ghostty-vt.wasm missing memory export');
	}
	const req = (name: string): ((...args: ReadonlyArray<number>) => number) => {
		const fn = raw[name];
		if (!isWasmFn(fn)) {
			throw new Error(`ghostty-vt.wasm missing export ${name}`);
		}
		return fn;
	};
	return {
		memory,
		ghostty_wasm_alloc: req('ghostty_wasm_alloc'),
		ghostty_wasm_free: req('ghostty_wasm_free'),
		ghostty_wasm_alloc_opaque: req('ghostty_wasm_alloc_opaque'),
		ghostty_wasm_free_opaque: req('ghostty_wasm_free_opaque'),
		ghostty_wasm_take_opaque: req('ghostty_wasm_take_opaque'),
		ghostty_terminal_new: req('ghostty_terminal_new'),
		ghostty_terminal_free: req('ghostty_terminal_free'),
		ghostty_terminal_reset: req('ghostty_terminal_reset'),
		ghostty_terminal_resize: req('ghostty_terminal_resize'),
		ghostty_terminal_vt_write: req('ghostty_terminal_vt_write'),
		ghostty_terminal_set: req('ghostty_terminal_set'),
		ghostty_terminal_get: req('ghostty_terminal_get'),
		ghostty_terminal_scroll_viewport: req('ghostty_terminal_scroll_viewport'),
		ghostty_render_state_new: req('ghostty_render_state_new'),
		ghostty_render_state_free: req('ghostty_render_state_free'),
		ghostty_render_state_update: req('ghostty_render_state_update'),
		ghostty_render_state_clean: req('ghostty_render_state_clean'),
		ghostty_render_state_get: req('ghostty_render_state_get'),
		ghostty_render_state_row_iterator_new: req('ghostty_render_state_row_iterator_new'),
		ghostty_render_state_row_iterator_free: req('ghostty_render_state_row_iterator_free'),
		ghostty_render_state_row_iterator_next: req('ghostty_render_state_row_iterator_next'),
		ghostty_render_state_row_iterator_next_dirty: req(
			'ghostty_render_state_row_iterator_next_dirty',
		),
		ghostty_render_state_row_get: req('ghostty_render_state_row_get'),
		ghostty_render_state_row_cells_new: req('ghostty_render_state_row_cells_new'),
		ghostty_render_state_row_cells_free: req('ghostty_render_state_row_cells_free'),
		ghostty_render_state_row_cells_next: req('ghostty_render_state_row_cells_next'),
		ghostty_render_state_row_cells_get: req('ghostty_render_state_row_cells_get'),
		ghostty_cell_get: req('ghostty_cell_get'),
	};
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

/**
 * Instantiate the `libghostty-vt` WebAssembly module from a URL, `Response`,
 * raw bytes, or precompiled `WebAssembly.Module`. Defaults to the bundled
 * `wasmUrl`.
 */
export async function loadGhosttyVt(
	source: WasmSource = wasmUrl,
	options?: LoadGhosttyVtOptions,
): Promise<LibGhosttyVtExports> {
	const imports: WebAssembly.Imports = {
		env: {
			log: options?.log ?? (() => undefined),
		},
	};
	if (isWasmModule(source)) {
		const instance = await WebAssembly.instantiate(source, imports);
		return extractGhosttyVtExports(instance.exports);
	}
	if (isArrayBuffer(source) || ArrayBuffer.isView(source)) {
		const result = await WebAssembly.instantiate(source, imports);
		return extractGhosttyVtExports(result.instance.exports);
	}
	if (isResponse(source)) {
		const result = await instantiateResponse(source, imports);
		return extractGhosttyVtExports(result.instance.exports);
	}
	const url = isUrl(source) ? source : new URL(source, import.meta.url);
	if (url.protocol === 'file:') {
		const bytes = await readLocalFileUrl(url);
		const result = await WebAssembly.instantiate(bytes, imports);
		return extractGhosttyVtExports(result.instance.exports);
	}
	const result = await instantiateResponse(await fetch(url), imports);
	return extractGhosttyVtExports(result.instance.exports);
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
	if (rc !== GHOSTTY_SUCCESS || handle === 0) {
		throw new Error(`libghostty-vt handle allocation failed (rc=${String(rc)})`);
	}
	return handle;
}
