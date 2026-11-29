# NodeChirp

**Small signals. Clear infrastructure visibility.**

[Русский](README.ru.md) · [Documentation](docs/README.md) · [Apache-2.0](LICENSE)

NodeChirp is a self-hosted monitoring service for servers and network endpoints. It combines TCP availability checks with telemetry from a lightweight Go agent and delivers state changes and charts through Telegram. There is no external monitoring database or web dashboard to maintain.

## What it does

- Detects outages and recoveries using configurable consecutive-check thresholds.
- Separately evaluates degradation from TCP latency, agent freshness and CPU usage.
- Receives CPU, RAM, disk and cumulative network counters through a per-node authenticated HTTP API.
- Stores short-term history in SQLite with configurable retention and WAL.
- Provides Telegram status, PNG charts and administrator-only configuration reload.

The core uses TypeScript, Fastify, SQLite and Chart.js; agents use Go and gopsutil. The repository version is `0.8.0` (release candidate, not yet accepted).

## Quick start

Requirements: Docker Engine and Compose v2, a Telegram bot and an allowed chat, unless Telegram is explicitly disabled. Create a real configuration locally; example values are not credentials or reachable monitoring targets.

```sh
cp config.example.yml config.yml
# Replace placeholders, configure real targets, and secure file permissions.
docker compose up -d --build
curl -fsS http://127.0.0.1:3000/health
```

The default binding is loopback. Remote agents need an operator-managed HTTPS ingress to `/api/ingest`. Do not expose the plain HTTP port publicly. The container runs unprivileged and reads the configuration from a read-only mount, not an image layer.

Build an agent using a supported patched Go toolchain (1.26 or 1.27):

```sh
cd go_bin
go build -o bin/nodechirp-agent .
cp config.example.json config.json
# Set node_name, URL, a unique strong token and actual interfaces/mounts.
./bin/nodechirp-agent -config config.json -once
```

## Documentation

See the [documentation index](docs/README.md) for architecture, config, API, deployment, agent installation, development, security and audit. The [Russian index](docs/ru/README.md) covers the same topics.

## Release status

Local Windows acceptance: 21/21 Core tests, TypeScript compilation, native SQLite/PNG, zero npm audit findings, Go tests and vet passed. The local Go 1.26.10 scan found a standard-library advisory; release agents will be built only on Linux CI with an updated Go toolchain and a blocking vulnerability check. Linux CI, agent-to-core and native source builds passed on Debian; both Debian image scans retain blocking OS findings. Alpine 3.24.4 passed all five CI jobs with zero Trivy findings on 2026-11-29. A targeted embedded SQLite upgrade and font-cache correction require revalidation; see [audit](docs/audit.md).

Developed and maintained by Flamy Studio. Licensed under Apache-2.0.
