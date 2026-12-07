---
"@victor-software-house/ghostty-wasm": patch
---

Cover the whole libghostty-vt 1.0.2 C API.

- Every function, typed by its wasm signature.
- Every enum, with the value type of each option key.
- Every struct, union, packed, alias, handle and callback layout.
- Every `#define` value, and the mode helpers.

A script writes the bindings from the wasm and the C headers.
`ghostty_cell_get` and the other 64-bit parameters now take a `bigint`.
