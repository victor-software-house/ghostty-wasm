# ghostty-wasm

Typed TypeScript bindings and the verified upstream `libghostty-vt` WebAssembly binary published as `@victor-software-house/ghostty-wasm` on public npm.

## Rules

1. **Public repository.**
   Never commit private URLs, private package references, local filesystem paths, credentials, or AI attribution.
2. **Upstream binary integrity.**
   `wasm/ghostty-vt.wasm` must come unmodified from an official signed Ghostty release at `release.files.ghostty.org`.
   Update `wasm/ghostty-vt.wasm.minisig`, `GHOSTTY_VT_VERSION`, `GHOSTTY_VT_SHA256`, `README.md`, and `THIRD-PARTY-NOTICES.md` together whenever the upstream binary moves.
3. **Verification.**
   Run `mise run verify` (or let pull request CI verify format, lint, typecheck, build, unit tests, `publint`, `attw`, and `ver check`).
4. **Releases.**
   `verctl` owns versioning, changelogs, tags, and public npm OIDC publishing via `.github/workflows/release.yml`.
   Add a `.changeset/<slug>.md` fragment (`"@victor-software-house/ghostty-wasm": patch`) for user-visible changes.
   Never edit `package.json` versions or `CHANGELOG.md` by hand.
5. **Single guide file.**
   `AGENTS.md` is the only guide file; add no `CLAUDE.md`.
