# Audit: 0.8.0 candidate

Source snapshot: 0be5405851c96da6c29dbc13004f030ad9a2aa5a (archive supplied by maintainer). Original core 0.7.2, agent 0.3.12. No original LICENSE in archive; Apache-2.0 added at maintainer request for owned source. No original Git history carried over. Configuration, test targets and examples use documentation addresses/placeholder values. `deps-prebuild.json` was a stale generated diagnostic (UTF-16), removed.

| Finding | Candidate change |
|---|---|
| Docker COPY config.yml (secret in image) and missing clean-build config | bind-only config; ignored in build context |
| `await bot.launch()` blocks long polling startup path | precheck before launch, onLaunch callback, retry/shutdown |
| disabled/removed token still authenticates | enabled lookup, transactionally disable/revoke removed nodes, support swaps |
| weak numeric/config validation; zero bucket infinite loop | bounds, uniqueness, graph budgets |
| metrics missing due to Go omitempty | pointer values; real zero serialized, missing omitted |
| Go build main.go excludes version.go | whole package builds and -version |
| graph misalignment, mislabeled bytes/sec, slot race | epoch grid, B/s, reserve slot before await |
| reload races and inconsistent config | staged validation/sync, immutable settings require restart, schedule generation guard |
| detached rejected finally | handled both promise outcomes |
| health error details/log raw error text | generic HTTP errors, structured sanitized errors |
| Telegram Markdown parsing, oversized status, authorization outside intended chat | plain text, split responses, restrict context |
| agent root, redirect token risk, cancellation | unprivileged unit, no redirects, HTTPS except loopback, signal context |

## Dependencies and local acceptance (2026-11-29)

- Windows amd64, Node.js 24.22.2 and npm 11.19.1. Fastify 5.12.8, fast-uri 3.1.9/4.2.4, find-my-way 9.10.2, YAML 2.9.1, Zod 4.6.7 and TypeScript 5.9.3. Removed date-fns and its adapter. Adapted Fastify error typing and Zod 4 nested defaults.
- Clean `npm ci --ignore-scripts` and native better-sqlite3/canvas rebuild passed. Both npm audits exited 0 with no findings (133 packages in the full audited graph).
- TypeScript check/build and 21/21 tests passed, including SQLite ingest, token lifecycle, reload guard and PNG. SQLite 3.51.2 and Canvas 3.2.1 loaded and exercised.
- Go 1.26.10, gopsutil v4.26.10: module tidy/verification, tests and vet passed. Windows amd64 CGO_ENABLED=0 build and `-version` passed; this binary is for local validation only.
- Windows `govulncheck` found [GO-2026-6859](https://pkg.go.dev/vuln/GO-2026-6859) in Go 1.26.10 standard library, exit 3; the reported fix is Go 1.26.11. No other findings in imported packages or required modules. Go security acceptance is not complete. The local binary is not distributed.
- Keep the Go module minimum at 1.26.0 for source compatibility. CI selects the latest patch releases in the Go 1.26/1.27 lines (`check-latest: true`, `GOTOOLCHAIN=local`), reports the actual toolchain and runs a blocking govulncheck. Release artifacts are Linux-only; CI evidence is pending.

## Evidence and limitations

- Initial offline checks: 18/18 TypeScript tests in transpile-only mode and isolated Go config tests. The maintainer's subsequent local acceptance above supersedes that partial stage.
- Linux CI, cross-builds, native library/license review, Trivy, real Telegram precheck/polling, sustained load and end-to-end Agent → Core remain pending.
- Outstanding risks: plaintext stored tokens, no core-global ingest rate limit or disk quota, best-effort nondurable alerts, non-atomic external notification during reload, Telegram startup callback not sustained polling proof, counter resets/interface selection, systemd target permissions, native binaries and platform builds. A security scanner cannot establish total security.

Before release: confirm Linux CI, govulncheck, Trivy and native component licenses, test end-to-end agent ingestion and record results. No release tag until accepted.
