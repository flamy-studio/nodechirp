// SPDX-License-Identifier: Apache-2.0
import { getDb } from './db';
import { randomUUID } from 'node:crypto';

export interface ServerRow {
  id: number;
  name: string;
  host: string;
  port: number;
  enabled: number;
  token: string;
  last_seen: number | null;
  last_core_check_ts: number | null;
  last_core_check_ok: number | null;
  last_core_latency_ms: number | null;
  last_core_check_reason: string | null;
  fsm_state: 'UP' | 'DOWN' | 'UNKNOWN';
  fsm_consecutive_ok: number;
  fsm_consecutive_fail: number;
  health_state: 'OK' | 'DEGRADED' | 'UNKNOWN';
  health_consecutive_ok: number;
  health_consecutive_degraded: number;
  health_last_reason: string | null;
  last_availability_alert_ts: number | null;
  last_health_alert_ts: number | null;
}

export interface SyncServerInput {
  name?: string;
  host?: string;
  port?: number;
  enabled?: boolean;
  token?: string;
}

export function syncServers(nodes: SyncServerInput[]) {
  const db = getDb();

  const upsert = db.prepare(`
    INSERT INTO servers (name, host, port, enabled, token)
    VALUES (@name, @host, @port, @enabled, @token)
    ON CONFLICT(name) DO UPDATE SET
      host = excluded.host,
      port = excluded.port,
      enabled = excluded.enabled,
      token = excluded.token
  `);

  const upsertMany = db.transaction((rows: SyncServerInput[]) => {
    const current = getAllServers();
    const incoming = new Map(rows.map(row => [row.name, row]));
    for (const old of current) {
      const next = incoming.get(old.name);
      if (!next || next.token !== old.token) {
        db.prepare('UPDATE servers SET token = ?, enabled = 0 WHERE id = ?').run(`revoked:${randomUUID()}`, old.id);
      }
      if (!next || next.host !== old.host || next.port !== old.port || Boolean(old.enabled) !== next.enabled || next.token !== old.token) {
        db.prepare("UPDATE servers SET last_seen = NULL, last_core_check_ts = NULL, last_core_check_ok = NULL, last_core_latency_ms = NULL, last_core_check_reason = NULL, fsm_state = 'UNKNOWN', fsm_consecutive_ok = 0, fsm_consecutive_fail = 0, health_state = 'UNKNOWN', health_consecutive_ok = 0, health_consecutive_degraded = 0, health_last_reason = NULL, last_availability_alert_ts = NULL, last_health_alert_ts = NULL WHERE id = ?").run(old.id);
      }
    }
    for (const row of rows) {
      if (!row.name || !row.host || row.port == null || row.enabled == null || !row.token) {
        continue;
      }

      upsert.run({
        name: row.name,
        host: row.host,
        port: row.port,
        enabled: row.enabled ? 1 : 0,
        token: row.token,
      });
    }
  });

  upsertMany(nodes);
}

export function getServerByToken(token: string): ServerRow | undefined {
  const db = getDb();
  return db.prepare('SELECT * FROM servers WHERE token = ? AND enabled = 1').get(token) as ServerRow | undefined;
}

export function getServerByName(name: string): ServerRow | undefined {
  const db = getDb();
  return db.prepare('SELECT * FROM servers WHERE name = ?').get(name) as ServerRow | undefined;
}

export function getAllServers(): ServerRow[] {
  const db = getDb();
  return db.prepare('SELECT * FROM servers').all() as ServerRow[];
}

export function updateLastSeen(serverId: number, ts: number) {
  const db = getDb();
  db.prepare('UPDATE servers SET last_seen = ? WHERE id = ?').run(ts, serverId);
}

export function updateCoreCheckStatus(serverId: number, ts: number, ok: boolean) {
  const db = getDb();
  db.prepare('UPDATE servers SET last_core_check_ts = ?, last_core_check_ok = ? WHERE id = ?').run(ts, ok ? 1 : 0, serverId);
}

export function updateCoreCheckSnapshot(
  serverId: number,
  ts: number,
  ok: boolean,
  latencyMs: number | null,
  reason: string,
  fsmState: 'UP' | 'DOWN' | 'UNKNOWN',
  consecutiveOk: number,
  consecutiveFail: number
) {
  const db = getDb();
  db.prepare(
    `
      UPDATE servers
      SET
        last_core_check_ts = ?,
        last_core_check_ok = ?,
        last_core_latency_ms = ?,
        last_core_check_reason = ?,
        fsm_state = ?,
        fsm_consecutive_ok = ?,
        fsm_consecutive_fail = ?
      WHERE id = ?
    `
  ).run(ts, ok ? 1 : 0, latencyMs, reason, fsmState, consecutiveOk, consecutiveFail, serverId);
}

export function updateHealthSnapshot(
  serverId: number,
  healthState: 'OK' | 'DEGRADED' | 'UNKNOWN',
  consecutiveOk: number,
  consecutiveDegraded: number,
  healthLastReason: string | null
) {
  const db = getDb();
  db.prepare(
    `
      UPDATE servers
      SET
        health_state = ?,
        health_consecutive_ok = ?,
        health_consecutive_degraded = ?,
        health_last_reason = ?
      WHERE id = ?
    `
  ).run(healthState, consecutiveOk, consecutiveDegraded, healthLastReason, serverId);
}

export function updateAvailabilityAlertTs(serverId: number, ts: number) {
  const db = getDb();
  db.prepare('UPDATE servers SET last_availability_alert_ts = ? WHERE id = ?').run(ts, serverId);
}

export function updateHealthAlertTs(serverId: number, ts: number) {
  const db = getDb();
  db.prepare('UPDATE servers SET last_health_alert_ts = ? WHERE id = ?').run(ts, serverId);
}
