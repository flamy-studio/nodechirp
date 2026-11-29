# Versioning

The new public baseline is proposed as v0.8.0, unifying the core (formerly 0.7.2) and agent (formerly 0.3.12). `package.json`, `package-lock.json` root and `go_bin/version.go` agree. Makefile defaults to 0.8.0; override VERSION for subsequent releases. The annotated tag must point to an accepted commit. Go build includes the whole package, not main.go alone; `-version` reports metadata.

Use fresh Git history and a new repository, not a fork or history import. Finish dependency refresh and acceptance before committing a public release. Protect main against deletion/force push. Keep ordinary push if desired. Commit both lockfiles and audit documentation. Publish a stable GitHub release only after Node, Go, Docker and security checks pass. Distribute Linux agent binaries only, built with a patched CI toolchain from the accepted tagged commit. Record SHA-256 checksums and build metadata. Cross-compilation alone is not a runtime test. Windows/macOS builds are developer checks only.

## Release preparation

Run **Agent release preparation** manually for the intended commit. The workflow uses Go 1.27.x with the latest patch, checks the Linux dependency graph for each target and produces three binaries, BUILDINFO.txt, original third-party license notices, project LICENSE/NOTICE and SHA256SUMS. It uploads a temporary Actions artifact only; it cannot create a GitHub Release. Inspect the license evidence and check the commit against a successful full CI before tagging or distributing files. Only amd64 is executed; arm64 and 386 are cross-built. The downloaded raw binaries may require `chmod +x` on Linux. Core remains source-distributed; no container image is published.
