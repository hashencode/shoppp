# Admin Template Provenance

This application was copied from the read-only `codex-admin-quick-start` template.

- Approved commit: `f2a969877c03be81be3a4791a5708c5bd57016af`
- Source tag: none
- Source commit time: 2026-11-24T16:22:44+08:00
- Source baseline updated on: 2026-11-30
- Ownership assertion: The user supplied this template and authorized copying the approved committed revision.
- Import policy: allowlist-only from the committed Git tree; the source worktree is never copied.
- Manifest: `../../tools/admin-template-manifest.json`

## Exclusions

- `.agents/`
- `.env*`
- `.git/`
- `.gstack/`
- `AGENTS.md`
- `bun.lock`
- `coverage/`
- `dist/`
- `node_modules/`
- `playwright-report/`
- `reports/`
- `test-results/`

## Local commerce adaptations

- The manifest hashes describe the approved upstream Git tree. A3 synchronizes shared code and reference pages while preserving Shoppp adaptations listed in [the local rules](docs/ai/shoppp-local-rules.md).
- Workspace package naming and root quality-gate integration.
- Cloudflare static-asset deployment configuration.
- Commerce routes, permissions, API integration, and pages added by later implementation units.
