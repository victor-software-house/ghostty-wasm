---
"@victor-software-house/ghostty-wasm": patch
---

Move `wasmUrl` and `smallWasmUrl` into separate modules and add `instantiateGhosttyVt`.
Bundlers now emit only the wasm file a caller imports.
