# ghostty-wasm

This package ships the signed `libghostty-vt` binary and its TypeScript bindings on public npm as `@victor-software-house/ghostty-wasm`.

## Rules

1. **Public repo.**
   Keep private links, local paths, tokens, and AI credits out of all files and commits.
2. **Signed upstream file.**
   `wasm/ghostty-vt.wasm` must come unchanged from an official Ghostty release on `release.files.ghostty.org`.
   When the binary moves, update `wasm/ghostty-vt.wasm.minisig`, `GHOSTTY_VT_SHA256`, `README.md`, and `THIRD-PARTY-NOTICES.md` in one change, and run `mise run abi:generate`.
3. **Generated bindings.**
   `mise run abi:generate` writes `src/generated/ghostty-vt.ts` and the `wasm/*.wasm.d.mts` declarations; never edit them by hand.
   A new function-like macro in the headers fails the tests until `src/macros.ts` has a function for it.
   `mise run abi:check` fails when a written file is stale.
   The bindings come from three sources:
   - the wasm's `ghostty_type_json()` gives the layouts;
   - the wasm's export table gives the signatures;
   - the C headers at the release tag give the names, docs and `#define` values.
4. **Checks.**
   Pull request CI runs `mise run verify` for format, lint, types, tests, package checks, and `ver check`.
5. **Releases.**
   `verctl` owns bumps, changelogs, tags, and npm OIDC publishing through `.github/workflows/release.yml`.
   Add a `.changeset/<slug>.md` file for user changes.
   Never edit `package.json` versions or `CHANGELOG.md` by hand.
6. **One guide.**
   `AGENTS.md` is the only guide file here; add no `CLAUDE.md`.
