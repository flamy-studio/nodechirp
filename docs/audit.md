# Audit: 0.8.0

Source snapshot: 0be5405851c96da6c29dbc13004f030ad9a2aa5a (archive supplied by maintainer). Original core 0.7.2, agent 0.3.12. No original LICENSE in archive; Apache-2.0 added at maintainer request for owned source. No original Git history carried over. Configuration, test targets and examples use documentation addresses/placeholder values. `deps-prebuild.json` was a stale generated diagnostic (UTF-16), removed.

| Finding | Change |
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
- Windows `govulncheck` found [GO-2026-6859](https://pkg.go.dev/vuln/GO-2026-6859) in Go 1.26.10 standard library, exit 3; the reported fix is Go 1.26.11. No other findings in imported packages or required modules. Go security acceptance on Linux subsequently passed (see below). The local binary is not distributed.
- Keep the Go module minimum at 1.26.0 for source compatibility. CI selects the latest patch releases in the Go 1.26/1.27 lines (`check-latest: true`, `GOTOOLCHAIN=local`), reports the actual toolchain and runs a blocking govulncheck. Release artifacts are Linux-only; Initial Linux CI evidence is recorded below.

## Initial Linux acceptance (2026-11-29)

[CI 46206277692](https://github.com/flamy-studio/nodechirp/actions/runs/46206277692), commit `c62c8c1`, succeeded overall. Supplied detailed logs cover Node 22 (21/21, both npm audits clean), Go 1.27.4 (race, vet, govulncheck clean, Linux amd64/arm64/386 CGO_ENABLED=0 builds; amd64 -version executed), Docker (HTTP, ingest, zero metrics, SQLite, PNG, TCP, runtime isolation). Node 24 and Go 1.26 detailed logs were absent from the supplied excerpt.

Trivy, Debian 12.15: 350 OS findings (28 Unknown, 138 Low, 124 Medium, 57 High, 3 Critical); no Node package findings. Critical: GLib CVE-2026-58016, libxml2 CVE-2026-6653, zlib CVE-2023-45853. Debian Security Tracker notes that the affected MiniZip component is not built from the Bookworm zlib source package. Scanner findings do not establish application-level reachability.

The candidate moves both Docker stages to Debian 13 Trixie, retaining Node 22 and glibc. CI adds a blocking High/Critical gate without exceptions, native linkage reporting, and an Agent → Core end-to-end test. The first Trixie run failed on report validation after successful functional checks. [CI 46207838386](https://github.com/flamy-studio/nodechirp/actions/runs/46207838386), commit `e368b19`, confirms both Node jobs and both Go jobs passed (Go 1.26.11 and 1.27.4, govulncheck clean). Native source builds, system linkage, Compose smoke and real Linux agent ingestion passed. Trivy inventory: 128 Debian packages and 117 Node records; no Node findings. Debian 13.8 had 291 OS records (23 Unknown, 106 Low, 95 Medium, 66 High, 1 Critical), including 67 blocking records with no reported fix (29 unique IDs). The security gate correctly failed.

The next candidate changes both Docker stages to Alpine 3.24 (musl) with the same Node major and native source builds. CI checks actual loaded libraries after exercising SQLite/PNG and validates Alpine package inventory. No CVE exceptions or severity relaxation. Alpine build, integration and scan acceptance subsequently passed (see below).

## Alpine acceptance and targeted follow-up (2026-11-29)

[CI 46208406436](https://github.com/flamy-studio/nodechirp/actions/runs/46208406436), commit `389515d`, all five jobs passed. Node 22/24 each passed 21 tests and both npm audit gates with zero findings; Go 1.26.11/1.27.4 passed race, vet, govulncheck and Linux amd64/arm64/386 builds. Only amd64 was executed. Alpine 3.24.4 passed clean source builds, Compose smoke, real Linux Agent → Core ingestion, native linkage, PNG and runtime isolation. Trivy 0.76.2 reported 72 Alpine packages, 117 Node records and zero findings at every severity; validator tests 10/10. No exceptions or ignored unfixed findings.

Two follow-ups were identified: the log contains Fontconfig cache-write errors despite successful PNG generation, and the embedded SQLite is 3.51.2. The Docker image sets `XDG_CACHE_HOME=/tmp/nodechirp-cache` on the existing writable tmpfs; the native runtime step rejects Fontconfig errors. SQLite 3.51.2 predates the [WAL-reset fix](https://sqlite.org/releaselog/3_51_3.html) and [FTS5 fixes](https://sqlite.org/cves.html) in 3.53.2. The attempted better-sqlite3 12.12.0 install failed with npm ETARGET despite its GitHub release; the maintainer still had SQLite 3.51.2 and 21 passing tests. Target better-sqlite3 13.2.0 instead (N-API, SQLite 3.54.1 expected from the 13.1.1 update; [upstream releases](https://github.com/WiseLibs/better-sqlite3/releases)). Docker explicitly builds the addon from source and removes packaged prebuilds; the actual runtime version gate remains >=3.53.3. No proof of application-level exploitability or database corruption was observed. The maintainer subsequently installed 13.2.0 and regenerated the lockfile; acceptance is recorded below.

## Final application and release preparation acceptance (2026-11-29)

- Local Windows: better-sqlite3 13.2.0, SQLite 3.54.1, clean install, 21/21 tests and both npm audits clean (132 audited packages).
- [CI 46209191784](https://github.com/flamy-studio/nodechirp/actions/runs/46209191784), `13d1064`: 5/5 jobs passed. Alpine 3.24.4, SQLite 3.54.1, native linkage, Fontconfig gate, Compose and real Linux Agent → Core passed. Trivy inventory: 72 Alpine packages, 116 Node records; zero findings at all severities.
- [CI 46210065765](https://github.com/flamy-studio/nodechirp/actions/runs/46210065765), `cbbeb06`: 5/5 jobs passed. [Agent preparation 46210091707](https://github.com/flamy-studio/nodechirp/actions/runs/46210091707) built statically linked Linux amd64/arm64/386 with Go 1.27.4, CGO_ENABLED=0, matching VCS revision and zero source govulncheck findings per target. Race tests, vet, amd64 version execution and seven SHA-256 checks passed. All seven hashes also matched after download. This is preparation evidence, not the final tagged build.
- Manual review of the generated THIRD-PARTY-NOTICES.txt (16 collected files): Go and x/sys BSD-3-Clause with PATENTS, gopsutil and go-sysconf BSD-3-Clause, numcpus Apache-2.0. The four modules match binary build metadata for all targets. Conservative toolchain notices include conditional BoringSSL texts; collection does not establish actual linkage. No blocking licensing conflict identified in the supplied notices. Original texts were collected by CI; independent byte-for-byte upstream comparison was not performed. Keep project LICENSE/NOTICE and third-party notices with the binaries. npm lockfile license metadata showed permissive licenses, including MIT alternatives for dual-licensed packages. Core is distributed as source; redistribution of prebuilt container images or bundled native/system libraries requires a separate license review.

## Evidence and limitations

- Initial offline checks: 18/18 TypeScript tests in transpile-only mode and isolated Go config tests. The maintainer's subsequent local acceptance above supersedes that partial stage.
- Alpine, SQLite and font-cache acceptance passed. Real Telegram precheck/polling, sustained load and runtime testing on arm64/386 hardware remain outside the accepted scope. The real Agent → Core test passed on both Trixie and Alpine.
- Outstanding risks: plaintext stored tokens, no core-global ingest rate limit or disk quota, best-effort nondurable alerts, non-atomic external notification during reload, Telegram startup callback not sustained polling proof, counter resets/interface selection, systemd target permissions, native binaries and platform builds. A security scanner cannot establish total security.

Release from a final commit with successful CI and a matching release preparation run; verify downloaded checksums and review any changed license notices before publishing.
