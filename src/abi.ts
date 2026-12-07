import type { GhosttyVtFunctions } from '@/generated/ghostty-vt';

/** SHA-256 digest of the default `ReleaseFast` build (`ghostty-vt-1.0.2.wasm`). */
export const GHOSTTY_VT_SHA256 = '96b619798ad941835cb29326182a46fd68a0aa948ee13c1b16e9bae9d1c84031';

/** SHA-256 digest of the `ReleaseSmall` build (`ghostty-vt-1.0.2-small.wasm`). */
export const GHOSTTY_VT_SMALL_SHA256 =
	'db63f0ed3525b5b562bdc80158bdca2bbdc1e978f8db5baf28d0db56b3fbdc2a';

export interface RgbColor {
	readonly r: number;
	readonly g: number;
	readonly b: number;
}

/**
 * The instantiated module: every exported function, its memory, its stack pointer and its function table.
 *
 * The table contains the callbacks the C API takes, such as an allocator's vtable or a formatter's writer.
 */
export interface LibGhosttyVtExports extends GhosttyVtFunctions {
	readonly memory: WebAssembly.Memory;
	readonly __stack_pointer: WebAssembly.Global;
	readonly __indirect_function_table: WebAssembly.Table;
}
