import type { LibGhosttyVtExports } from '@/abi';
import type { LoadGhosttyVtOptions, WasmSource } from '@/runtime';
import { instantiateGhosttyVt } from '@/runtime';
import { wasmUrl } from '@/wasm-url';

/**
 * Instantiate the `libghostty-vt` WebAssembly module from a URL, `Response`,
 * raw bytes, or precompiled `WebAssembly.Module`. Defaults to the bundled
 * `wasmUrl`.
 */
export async function loadGhosttyVt(
	source: WasmSource = wasmUrl,
	options?: LoadGhosttyVtOptions,
): Promise<LibGhosttyVtExports> {
	return await instantiateGhosttyVt(source, options);
}
