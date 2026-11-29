# Changelog

## 0.8.0

- Rename Moni Node to NodeChirp and unify core/agent versioning; Apache-2.0 for owned source.
- Harden config, ingest authorization, token lifecycle, scheduler, Telegram lifecycle and graph rendering.
- Fix agent zero samples, build metadata, cancellation, redirects and service privilege.
- Neutralize deployment networking, protect config mounts and reduce runtime surface.
- Add bilingual docs, regression tests, CI, Dependabot and initial image review.
- Refresh Fastify, YAML, Zod 4, TypeScript and gopsutil v4; remove unused date dependencies and adapt validation/error handling.
- Local Core and Agent functional acceptance passed; npm audits clean. Initial Linux CI and Compose smoke passed; Go 1.27.4 vulnerability scan clean.
- Replace Bookworm with Trixie following the initial OS CVE report; add blocking image gate, native linkage report and agent-to-core smoke. Trixie source builds and agent E2E passed; OS gate failed (291 findings, 67 High/Critical).
- Alpine 3.24.4 passed all five CI jobs, native linkage, real agent E2E and Trivy with zero findings.
- Require embedded SQLite >=3.53.3 and use a temporary writable font cache while preserving read-only root filesystem. Upgrade better-sqlite3 to 13.2.0 (SQLite 3.54.1, N-API) with explicit native source compilation in Docker. Local and Linux CI revalidation passed, including Fontconfig and zero Trivy findings.
- Add a manually triggered Linux agent release workflow with architecture-specific govulncheck, build metadata, original license notices and SHA256SUMS. Initial release build and downloaded checksums verified.
