import type { LibGhosttyVtExports } from '@/abi';
import type { LoadGhosttyVtOptions, WasmSource } from '@/runtime';
import { instantiateGhosttyVt } from '@/runtime';
import { smallWasmUrl } from '@/small-wasm-url';

export * from '@/bindings';
export { smallWasmUrl } from '@/small-wasm-url';

/**
 * Load the `ReleaseSmall` `libghostty-vt` WebAssembly module.
 * Defaults to `smallWasmUrl` and never references the full binary.
 */
export async function loadGhosttyVtSmall(
	source: WasmSource = smallWasmUrl,
	options?: LoadGhosttyVtOptions,
): Promise<LibGhosttyVtExports> {
	return await instantiateGhosttyVt(source, options);
}
