# @victor-software-house/ghostty-wasm

Official signed `libghostty-vt` WebAssembly binaries (`ghostty-vt-1.0.2.wasm` default `ReleaseFast` build plus `ghostty-vt-1.0.2-small.wasm` `ReleaseSmall` build) and typed TypeScript ABI bindings, packaged for bundlers and browsers.

## Install

```sh
bun add @victor-software-house/ghostty-wasm
```

## Usage

```ts
import {
  instantiateGhosttyVt,
  loadGhosttyVt,
  smallWasmUrl,
} from "@victor-software-house/ghostty-wasm";

// Default: full ReleaseFast build (recommended for runtime speed).
const api = await loadGhosttyVt();

// Opt-in: size-optimized ReleaseSmall build without bundling the full binary.
const smallApi = await instantiateGhosttyVt(smallWasmUrl);
```

For Vite or other bundlers that copy `.wasm` assets explicitly:

```ts
import ghosttySmallUrl from "@victor-software-house/ghostty-wasm/ghostty-vt-small.wasm?url";
import { instantiateGhosttyVt } from "@victor-software-house/ghostty-wasm";

const api = await instantiateGhosttyVt(ghosttySmallUrl);
```

## Provenance

- Default (`ReleaseFast`, `wasm/ghostty-vt.wasm`): [ghostty-vt-1.0.2.wasm](https://release.files.ghostty.org/libghostty-vt/1.0.2/ghostty-vt-1.0.2.wasm), SHA-256 `96b619798ad941835cb29326182a46fd68a0aa948ee13c1b16e9bae9d1c84031`, signature `wasm/ghostty-vt.wasm.minisig`.
- Small (`ReleaseSmall`, `wasm/ghostty-vt-small.wasm`): [ghostty-vt-1.0.2-small.wasm](https://release.files.ghostty.org/libghostty-vt/1.0.2/ghostty-vt-1.0.2-small.wasm), SHA-256 `db63f0ed3525b5b562bdc80158bdca2bbdc1e978f8db5baf28d0db56b3fbdc2a`, signature `wasm/ghostty-vt-small.wasm.minisig`.

## License

MIT.
See [LICENSE](LICENSE) and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
