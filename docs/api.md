# HTTP API

Default prefix `/api`; `GET /health` always exists, `GET /api/health` is an alias. Health returns 200 when HTTP and SQLite are ready, even if Telegram is degraded; 503 when not ready or the database probe fails. Fields: status, service (`nodechirp-core`), readiness, telegram (`starting`, `up`, `down`, `disabled`), precheck, db. Health is a limited operational signal, not a complete liveness proof of every target.

`POST /api/ingest` accepts application/json, up to 4096 bytes. Header `Authorization: Bearer TOKEN`. Tokens are node-specific; disabled and removed nodes cannot authenticate. Optional `node` must match the authorized name. Optional `ts` is validated but not used as the storage timestamp. At least one metric must be present. Percentages `cpu`, `ram`, `disk` range 0–100. `net_rx_total`, `net_tx_total` are nonnegative safe integers (bytes), max 2^53−1. Missing fields are NULL; zero is a real sample. Unknown keys are rejected. Writes and last_seen update occur in one transaction.

```sh
curl -sS https://monitor.example.com/api/ingest \
  -H 'Authorization: Bearer REPLACE_WITH_RANDOM_NODE_1_TOKEN' \
  -H 'Content-Type: application/json' \
  -d '{"node":"node-1","cpu":0,"ram":42.5,"net_rx_total":123456}'
```

Responses: 200 `{"ok":true}`, 400 invalid data/name, 401 unauthorized/invalid token, 413 oversized payload, 415 unsupported media type, 500 generic internal error. Same-second writes replace previous values; retries may create another sample in a later second. No exactly-once guarantee. Enforce rate limits and TLS at ingress. There is no public metrics export endpoint.
