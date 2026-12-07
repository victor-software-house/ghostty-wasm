# @victor-software-house/ghostty-wasm

Official signed `libghostty-vt` WebAssembly binaries (`ghostty-vt-1.0.2.wasm` default `ReleaseFast` build plus `ghostty-vt-1.0.2-small.wasm` `ReleaseSmall` build) and typed TypeScript ABI bindings, packaged for bundlers and browsers.

## Install

```sh
bun add @victor-software-house/ghostty-wasm
```

## Usage

```ts
import { loadGhosttyVt, smallWasmUrl, wasmUrl } from "@victor-software-house/ghostty-wasm";

// Default: full ReleaseFast build (recommended for runtime speed).
const api = await loadGhosttyVt();

// Opt-in: size-optimized ReleaseSmall build.
const smallApi = await loadGhosttyVt(smallWasmUrl);
```

For Vite or other bundlers that copy `.wasm` assets explicitly:

```ts
import ghosttyWasmUrl from "@victor-software-house/ghostty-wasm/ghostty-vt.wasm?url";
import { loadGhosttyVt } from "@victor-software-house/ghostty-wasm";

const api = await loadGhosttyVt(ghosttyWasmUrl);
```

## Bindings

The bindings cover the whole libghostty-vt `1.0.2` C API.
`mise run abi:generate` writes them from the wasm and the C headers at the `vt-1.0.2` tag.

| Export | Contains |
|:--|:--|
| `GhosttyVtFunctions` | Every exported function, typed by its wasm signature and C declaration, with the C declaration in its docs |
| Enums such as `GhosttyResult` | The values of each C enum, and `<Enum>Keys` with the value type of each option key |
| Layouts such as `GhosttySelection` | The size, alignment and fields of each struct, union, packed integer, alias, handle and callback |
| `GHOSTTY_VT_TYPES` | Every type by name, as `ghostty_type_json()` reports it |
| `GHOSTTY_*` constants | Each `#define` value of the headers, such as `GHOSTTY_MODE_INSERT` |
| `ghosttyModeNew`, `ghosttyModeValue`, `ghosttyModeAnsi` | The `static inline` mode functions of `modes.h` |
| `ghosttyInitSized`, `ghosttyColorPaletteMaskSet` and the other macro functions | One function for each function-like macro of the headers, which `GHOSTTY_VT_MACROS` lists |

Enum parameters and results take their enum's type.
A 64-bit parameter, such as a `GhosttyCell`, is a `bigint`.
A struct passed by value is a pointer to it.

```ts
import { GhosttyPoint, GhosttyPointTag, loadGhosttyVt } from "@victor-software-house/ghostty-wasm";

const api = await loadGhosttyVt();
const point = api.ghostty_wasm_alloc(GhosttyPoint.size);
new DataView(api.memory.buffer).setUint32(point + GhosttyPoint.fields.tag.offset, GhosttyPointTag.VIEWPORT, true);
```

## Provenance

- Default (`ReleaseFast`, `wasm/ghostty-vt.wasm`): [ghostty-vt-1.0.2.wasm](https://release.files.ghostty.org/libghostty-vt/1.0.2/ghostty-vt-1.0.2.wasm), SHA-256 `96b619798ad941835cb29326182a46fd68a0aa948ee13c1b16e9bae9d1c84031`, signature `wasm/ghostty-vt.wasm.minisig`.
- Small (`ReleaseSmall`, `wasm/ghostty-vt-small.wasm`): [ghostty-vt-1.0.2-small.wasm](https://release.files.ghostty.org/libghostty-vt/1.0.2/ghostty-vt-1.0.2-small.wasm), SHA-256 `db63f0ed3525b5b562bdc80158bdca2bbdc1e978f8db5baf28d0db56b3fbdc2a`, signature `wasm/ghostty-vt-small.wasm.minisig`.

## License

MIT.
See [LICENSE](LICENSE) and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
