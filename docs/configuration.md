# Configuration

Copy `config.example.yml` to `config.yml`. `CONFIG_PATH` selects a file. YAML is parsed and validated by Zod. The examples use documentation addresses (192.0.2.0/24) and synthetic IDs/tokens. Generate independent random tokens of at least 32 random bytes, e.g. `openssl rand -hex 32`; schema minimum is 16 characters. Keep tokens in a protected local config, not Git. The same name and token must be configured on its agent. Enabled example tokens are rejected until replaced.

| Setting | Default / semantics |
|---|---|
| telegram.enabled | true; false disables all Telegram I/O |
| telegram.bot_token, chat_id, admin_user_ids | required; dummy values allowed for disabled mode |
| telegram.rate_limit | global 10/s, chat 2/s, burst 20, queue 500, retries 5, base 500 ms |
| storage.sqlite_path | required; use /app/data/monitor.db or ./data/monitor.db |
| storage.wal_enabled | true |
| checker.interval_sec / timeout_sec | 30 / 5 seconds |
| checker.down_after / up_after | 3 / 2 checks |
| checker.alert_cooldown_sec | 300 seconds (0 disables cooldown) |
| checker.degraded | enabled; slow TCP 1200 ms; degraded_after 2; healthy_after 2; cooldown 300 s |
| checker.degraded.agent_stale_sec | 180 s; ignore_agent_until_first_seen true |
| checker.degraded.metric_fresh_sec / cpu_high_pct | 180 s / 95% |
| metrics.retention_hours | 24; 1–8760 |
| metrics.graph_bucket_sec | 60; positive integer |
| metrics.graph_request_window_hours | 6; max 168; capped by retention |
| metrics.graph_max_concurrent_renders / graph_user_cooldown_sec | 1 / 15; max 4 renders |
| http.listen_addr / base_path | 0.0.0.0:3000 / /api; bracket IPv6 addresses |
| startup.precheck | enabled, notify_chat; fatal Telegram/chat flags default false |
| nodes | up to 100 entries; unique names/tokens, enabled flag, host and port |

Node-level overrides: interval_sec, timeout_sec, down_after, up_after and degraded.slow_connect_ms, agent_stale_sec, cpu_high_pct. Names use ASCII letters, digits, dot, hyphen or underscore (1–80); ports 1–65535. Graph budget max 5,000 buckets per series and 100,000 configured bucket slots; max 100,000 raw samples per chart. Timeout max 120 seconds. Values outside schema bounds are rejected.

`/reload` applies nodes, checker and metrics; Telegram, storage, HTTP and startup changes require restart. Invalid config and failed server reconciliation leave the previously published config active. Retention cleanup runs immediately on reload. Decreasing retention deletes older history. Back up before such changes. Node identity changes reset status; old metrics remain by name. The Compose healthcheck assumes internal port 3000; use HTTP_PORT to vary the host port, not listen_addr.
