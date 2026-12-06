# @victor-software-house/ghostty-wasm

Official signed `libghostty-vt` WebAssembly binary (`ghostty-vt-1.0.2-small.wasm`) and typed TypeScript ABI bindings, packaged for bundlers and browsers.

## Install

```sh
bun add @victor-software-house/ghostty-wasm
```

## Usage

```ts
import { loadGhosttyVt, wasmUrl } from "@victor-software-house/ghostty-wasm";

const api = await loadGhosttyVt();
```

For Vite or other bundlers that copy `.wasm` assets explicitly:

```ts
import ghosttyWasmUrl from "@victor-software-house/ghostty-wasm/ghostty-vt.wasm?url";
import { loadGhosttyVt } from "@victor-software-house/ghostty-wasm";

const api = await loadGhosttyVt(ghosttyWasmUrl);
```

## Provenance

- Upstream release: `libghostty-vt` `1.0.2` (`https://release.files.ghostty.org/libghostty-vt/1.0.2/ghostty-vt-1.0.2-small.wasm`).
- SHA-256: `db63f0ed3525b5b562bdc80158bdca2bbdc1e978f8db5baf28d0db56b3fbdc2a`.
- Detached signature: `wasm/ghostty-vt.wasm.minisig`.

## License

MIT.
See [LICENSE](LICENSE) and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
