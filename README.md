# @victor-software-house/ghostty-wasm

Official signed `libghostty-vt` WebAssembly binaries (`ghostty-vt-1.0.2.wasm` default `ReleaseFast` build plus `ghostty-vt-1.0.2-small.wasm` `ReleaseSmall` build) and typed TypeScript ABI bindings, packaged for bundlers and browsers.

## Install

```sh
bun add @victor-software-house/ghostty-wasm
```

## Usage

```ts
import { loadGhosttyVt } from "@victor-software-house/ghostty-wasm/full";
import { loadGhosttyVtSmall } from "@victor-software-house/ghostty-wasm/small";

// Full ReleaseFast build (emits only ghostty-vt.wasm).
const api = await loadGhosttyVt();

// Small ReleaseSmall build (emits only ghostty-vt-small.wasm).
const smallApi = await loadGhosttyVtSmall();
```

For Vite or other bundlers that copy `.wasm` assets with `?url` (emits no extra `.wasm` file):

```ts
import ghosttySmallUrl from "@victor-software-house/ghostty-wasm/ghostty-vt-small.wasm?url";
import { instantiateGhosttyVt } from "@victor-software-house/ghostty-wasm/abi";

const api = await instantiateGhosttyVt(ghosttySmallUrl);
```

## Provenance

- Default (`ReleaseFast`, `wasm/ghostty-vt.wasm`): [ghostty-vt-1.0.2.wasm](https://release.files.ghostty.org/libghostty-vt/1.0.2/ghostty-vt-1.0.2.wasm), SHA-256 `96b619798ad941835cb29326182a46fd68a0aa948ee13c1b16e9bae9d1c84031`, signature `wasm/ghostty-vt.wasm.minisig`.
- Small (`ReleaseSmall`, `wasm/ghostty-vt-small.wasm`): [ghostty-vt-1.0.2-small.wasm](https://release.files.ghostty.org/libghostty-vt/1.0.2/ghostty-vt-1.0.2-small.wasm), SHA-256 `db63f0ed3525b5b562bdc80158bdca2bbdc1e978f8db5baf28d0db56b3fbdc2a`, signature `wasm/ghostty-vt-small.wasm.minisig`.

## License

MIT.
See [LICENSE](LICENSE) and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
