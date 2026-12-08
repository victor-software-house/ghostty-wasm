# Changelog

## @victor-software-house/ghostty-wasm [0.0.3](https://github.com/victor-software-house/ghostty-wasm/compare/v0.0.2...v0.0.3) - 2026-12-08

- Add `./abi`, `./small`, and `./full` subpath exports plus `loadGhosttyVtSmall`.
  Vite and other bundlers now emit only the wasm file a caller imports ([`77bee9b`](https://github.com/victor-software-house/ghostty-wasm/commit/77bee9b516f781c57d015e5cbaed1a1a6c8ae488)).

## @victor-software-house/ghostty-wasm [0.0.2](https://github.com/victor-software-house/ghostty-wasm/compare/v0.0.1...v0.0.2) - 2026-12-08

- Move `wasmUrl` and `smallWasmUrl` into separate modules and add `instantiateGhosttyVt`.
  Bundlers now emit only the wasm file a caller imports ([`0b130fe`](https://github.com/victor-software-house/ghostty-wasm/commit/0b130fe8830abebf57095d93d127a25798e6fe6c)).

## @victor-software-house/ghostty-wasm 0.0.1 - 2026-12-08

- Add full `libghostty-vt` 1.0.2 bindings for all functions, enums, layouts, defines, and macros.
  Generate them from the wasm files and pinned upstream headers using Clang and `wasm-tools` ([`aae6838`](https://github.com/victor-software-house/ghostty-wasm/commit/aae6838ab9fa97b2019cd11e9944b0e0b6b9e870)).
