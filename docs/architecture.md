# Architecture

```text
Go agent -- HTTPS POST /api/ingest --> Fastify core --> SQLite
                                         |              ^
Configured TCP targets <-- TCP probes ---+              |
                                         +--> state machine / graph renderer
                                         +--> Telegram queue --> Bot API
```

The core is a single Node.js process. `src/app.ts` loads YAML, initializes SQLite, reconciles configured nodes, starts HTTP, cleanup, and per-node TCP timers. Telegram is an independent long-polling integration. Startup prechecks run before polling; the onLaunch callback reports initialization, not proof of sustained polling. Failed polling is retried after 30 seconds; explicit fatal precheck settings exit nonzero. `telegram.enabled: false` runs the HTTP, storage and checker without Bot API calls, alerts or commands.

`checker/state.ts` maintains consecutive-success/failure counters. Availability is UNKNOWN / UP / DOWN; health is UNKNOWN / OK / DEGRADED. A TCP connection only proves a port accepts connections, not application correctness. Degradation is assessed on successful checks using latency, recent agent data and CPU; on confirmed DOWN health resets to UNKNOWN. Separate cooldowns suppress repeated DOWN/DEGRADED transitions; recoveries bypass cooldown. Alert delivery is best effort, not durable; a suppressed or failed transition is not guaranteed to be replayed. The scheduler has one in-flight probe per node and rejects stale callbacks after reload.

`servers` holds node identity, token and persisted state; `metrics` stores numeric values keyed by `(ts, server_id)` using core receipt time in seconds. A same-second sample replaces the preceding one. Disabled/removed nodes are denied ingest and omitted from status/graphs; their old history remains until retention. Reusing a name reuses its history; use a new name for a different machine. No distributed workers, database replication or HA coordination are implemented.

Graphs bucket samples on epoch-aligned intervals; network rates are bytes/second from cumulative counter deltas, skipping resets. Missing buckets are gaps, not zeros. Rendering uses native Cairo/canvas; graph sample and point budgets protect memory. All times are core wall-clock seconds, graph labels use core local time.
