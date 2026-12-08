# ghostty-wasm

This package ships the signed `libghostty-vt` binary and its TypeScript bindings on public npm as `@victor-software-house/ghostty-wasm`.

## Rules

1. **Public repo.**
   Keep private links, local paths, tokens, and AI credits out of all files and commits.
2. **Signed upstream file and generated bindings.**
   `wasm/ghostty-vt.wasm` must come unchanged from an official Ghostty release on `release.files.ghostty.org`.
   `.config/ghostty-vt.toml` lists the pinned upstream tag, commit, wasm files, and SHA-256 hashes.
   When the binary moves, update `.config/ghostty-vt.toml`, `wasm/*.minisig`, `README.md`, and `THIRD-PARTY-NOTICES.md`, then run `mise run abi:refresh` and `mise run abi:generate`.
   Do not edit `src/generated/` or `wasm/*.d.mts` by hand.
   `mise run abi:check` checks them against `.config/ghostty-vt.toml`.
3. **Checks.**
   Pull request CI runs `mise run verify` for format, lint, types, tests, package checks, and `ver check`.
4. **Releases.**
   `verctl` owns bumps, changelogs, tags, and npm OIDC publishing through `.github/workflows/release.yml`.
   Add a `.changeset/<slug>.md` file for user changes.
   Never edit `package.json` versions or `CHANGELOG.md` by hand.
5. **One guide.**
   `AGENTS.md` is the only guide file here; add no `CLAUDE.md`.
