---
"@victor-software-house/ghostty-wasm": patch
---

Add `./abi`, `./small`, and `./full` subpath exports plus `loadGhosttyVtSmall`.
Vite and other bundlers now emit only the wasm file a caller imports.
