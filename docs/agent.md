# Agent

`go_bin/` is an independent Go module using gopsutil v4.26.10. Use a supported patched Go 1.26/1.27 toolchain. `go build -o bin/nodechirp-agent .` includes version.go; `-version` reports version/commit/build time. `make build-linux` targets Linux amd64/arm64/386. Release binaries are Linux-only and built by accepted CI; `make build-all` remains an optional developer target. `-example-config` creates a new example without overwriting a file. `-once` collects and sends one sample with retries and exits nonzero on failure.

Config JSON: node_name, server_url, token, interval_sec (60), timeout_sec (10), retry_max_attempts (4), retry_base_ms (500), retry_max_ms (8000), retry_jitter_ms (300 in example), retry_on_5xx (true), collect_cpu/memory/disk/network (default true), disk_mount_points (root by default), network_interfaces (all when empty). At least one metric enabled. HTTPS mandatory outside loopback. Redirects refused. Retry network failures/429 and optionally 5xx, not permanent 4xx; no persistent spool, Retry-After not yet honored by agent. Shutdown cancels HTTP/retry waits; OS collection may take time. CPU sampled over 100ms, disk maximum utilization across selected mounts, counters summed for selected interfaces. Missing/unavailable metrics omitted, real zeros preserved. Node does not send hostname/OS fields. Check mount/interface permissions on the target.

## Linux systemd

```sh
sudo useradd --system --no-create-home --shell /usr/sbin/nologin nodechirp
sudo install -m 0755 bin/nodechirp-agent /usr/local/bin/nodechirp-agent
sudo install -d -m 0750 -o root -g nodechirp /etc/nodechirp-agent
sudo install -m 0640 -o root -g nodechirp config.json /etc/nodechirp-agent/config.json
sudo install -m 0644 nodechirp-agent.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now nodechirp-agent
journalctl -u nodechirp-agent -n 50
```

The service is unprivileged and hardened. Grant only required read permissions for selected metrics; ProtectHome may hide home mounts, and platform-specific sensors may need adjustments. Do not run as root by default. Disable legacy service before switching. Windows/macOS builds are optional developer checks, not distributed release binaries.
