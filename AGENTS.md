# ghostty-wasm

This package ships the signed `libghostty-vt` binary and its TypeScript bindings on public npm as `@victor-software-house/ghostty-wasm`.

## Rules

1. **Public repo.**
   Keep private links, local paths, tokens, and AI credits out of all files and commits.
2. **Signed upstream file and generated bindings.**
   `wasm/ghostty-vt.wasm` and `wasm/ghostty-vt-small.wasm` come unchanged from `release.files.ghostty.org`.
   `.config/ghostty-vt.toml` pins the upstream tag, commit, minisign key, wasm files, and SHA-256 hashes.
   Run `mise run abi:bump` to pull a new `vt-*` release, verify its signatures, and regenerate bindings.
   `.github/workflows/upstream-sync.yml` runs that check daily.
   Do not edit `src/generated/` or `wasm/*.d.mts` by hand; `mise run abi:check` checks them.
3. **Checks.**
   Pull request CI runs `mise run verify` for format, lint, types, tests, package checks, and `ver check`.
4. **Releases.**
   `verctl` owns bumps, changelogs, tags, and npm OIDC publishing through `.github/workflows/release.yml`.
   Add a `.changeset/<slug>.md` file for user changes.
   Never edit `package.json` versions or `CHANGELOG.md` by hand.
5. **One guide.**
   `AGENTS.md` is the only guide file here; add no `CLAUDE.md`.
