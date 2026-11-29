# Changelog

## 0.8.0 (candidate)

- Rename Moni Node to NodeChirp and unify core/agent versioning; Apache-2.0 for owned source.
- Harden config, ingest authorization, token lifecycle, scheduler, Telegram lifecycle and graph rendering.
- Fix agent zero samples, build metadata, cancellation, redirects and service privilege.
- Neutralize deployment networking, protect config mounts and reduce runtime surface.
- Add bilingual docs, regression tests, CI, Dependabot and initial image review.
- Refresh Fastify, YAML, Zod 4, TypeScript and gopsutil v4; remove unused date dependencies and adapt validation/error handling.
- Local Core and Agent functional acceptance passed; npm audits clean. Initial Linux CI and Compose smoke passed; Go 1.27.4 vulnerability scan clean.
- Replace Bookworm with Trixie following the initial OS CVE report; add blocking image gate, native linkage report and agent-to-core smoke. New image acceptance pending.
