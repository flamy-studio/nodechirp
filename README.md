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

The core uses TypeScript, Fastify, SQLite and Chart.js; agents use Go and gopsutil. The repository version is `0.8.0`.

## Quick start

Requirements: Docker Engine and Compose v2, a Telegram bot and an allowed chat, unless Telegram is explicitly disabled. Create a real configuration locally; example values are not credentials or reachable monitoring targets.

```sh
cp config.example.yml config.yml
# Replace placeholders, configure real targets, and secure file permissions.
docker compose up -d --build
curl -fsS http://127.0.0.1:3000/health
```

The default binding is loopback. Remote agents need an operator-managed HTTPS ingress to `/api/ingest`. Do not expose the plain HTTP port publicly. The container runs unprivileged and reads the configuration from a read-only mount, not an image layer.

Linux agent binaries are provided through [GitHub Releases](https://github.com/flamy-studio/nodechirp/releases) with SHA256SUMS and third-party notices. Alternatively, build from source using a supported patched Go toolchain (1.26 or 1.27):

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

Acceptance (2026-11-29): 21/21 Core tests on Windows and Linux (Node 22/24), Linux Go 1.26/1.27 tests and vulnerability checks, and real Agent → Core integration passed. Alpine 3.24.4 with better-sqlite3 13.2.0 and embedded SQLite 3.54.1 passed the native runtime checks and Trivy with zero findings. Linux agent release preparation passed for amd64, arm64 and 386; only amd64 was executed. See the [audit](docs/audit.md) for evidence and limitations.

Developed and maintained by Flamy Studio. Licensed under Apache-2.0.
