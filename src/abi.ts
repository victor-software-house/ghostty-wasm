import type { GhosttyVtFunctions } from '@/generated/functions';

export interface RgbColor {
	readonly r: number;
	readonly g: number;
	readonly b: number;
}

/** All wasm exports: C calls, memory, stack, and table. */
export interface LibGhosttyVtExports extends GhosttyVtFunctions {
	readonly memory: WebAssembly.Memory;
	readonly __stack_pointer: WebAssembly.Global;
	readonly __indirect_function_table: WebAssembly.Table;
}
