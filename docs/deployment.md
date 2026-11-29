# Deployment

## Container

Use Docker Compose v2. Copy and edit config.example.yml; ensure `config.yml` is readable by container UID 1000 without making it world-readable (e.g. owner UID 1000 and mode 0600 on a Linux host, or restricted group 0640). Docker Desktop bind permission behavior differs. Keep the example separate. Do not bake configuration or tokens into images. The bind mount fails if the host file is missing.

```sh
cp config.example.yml config.yml
# edit config before startup
chmod 600 config.yml
# set file ownership/access for container UID 1000 as appropriate
docker compose config --quiet
docker compose up -d --build --wait
curl -fsS http://127.0.0.1:3000/health
docker compose logs --tail 100 core
```

Compose uses a project-local bridge, loopback host port, named monitor-data volume, nonroot user, read-only root filesystem, tmpfs, no capabilities and resource limits (1 CPU, 512 MiB, 128 PIDs). Sizing is an initial default, not a benchmark. Native build uses Alpine 3.24 (musl), Cairo/Pango development packages and forced source rebuild of both native modules. Do not copy glibc or Windows native addons into the image. Alpine integration acceptance passed; the writable font cache uses `XDG_CACHE_HOME=/tmp/nodechirp-cache` on the existing tmpfs (verified by CI 46209191784). Runtime contains matching shared libraries and system fonts, not development compilers or npm/Yarn/Corepack. Verify the actual image via CI. For updates: `docker compose build --pull --no-cache && docker compose up -d --wait`. Never use `down -v` on real data.

## HTTPS ingress

Expose only necessary routes via a host reverse proxy, e.g. Caddy:

```caddyfile
monitor.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

Configure limits (4 KiB body plus header overhead, request rate, connection limits), restrict health endpoints if possible and use TLS. Ensure the agent can reach the ingress; the core needs outbound DNS, configured TCP target access and Telegram HTTPS if enabled. For a containerized reverse proxy, supply an explicit local Compose override with a shared network and upstream `core:3000`; no named private deployment network is assumed. Keep internal port 3000. `HTTP_PORT` changes only the loopback host binding.

## Existing installation

Renamed image/service/agent/volume names are not a migration. For real data, stop the old core, make a SQLite-consistent backup (including WAL or using SQLite backup), explicitly mount the existing volume or restore to the new volume, then validate. Never run two cores against one DB or Telegram bot. Historical Git commits are intentionally not imported; this does not authorize deleting live telemetry.
