// SPDX-License-Identifier: Apache-2.0
import { getDb } from './db';

export interface MetricRow {
  ts: number;
  server_id: number;
  cpu: number | null;
  ram: number | null;
  disk: number | null;
  net_rx_total: number | null;
  net_tx_total: number | null;
}

export function insertMetric(row: MetricRow) {
  const db = getDb();
  db.prepare(`
    INSERT OR REPLACE INTO metrics (ts, server_id, cpu, ram, disk, net_rx_total, net_tx_total)
    VALUES (@ts, @server_id, @cpu, @ram, @disk, @net_rx_total, @net_tx_total)
  `).run(row);
}

export function getMetrics(serverId: number, fromTs: number, toTs: number): MetricRow[] {
  const db = getDb();
  return db.prepare(`
    SELECT * FROM metrics
    WHERE server_id = ? AND ts >= ? AND ts <= ?
    ORDER BY ts ASC
    LIMIT 100001
  `).all(serverId, fromTs, toTs) as MetricRow[];
}

export function getLatestMetric(serverId: number): MetricRow | undefined {
  const db = getDb();
  return db.prepare(`
    SELECT * FROM metrics
    WHERE server_id = ?
    ORDER BY ts DESC
    LIMIT 1
  `).get(serverId) as MetricRow | undefined;
}

export function getMetricsAllServers(fromTs: number, toTs: number): MetricRow[] {
  const db = getDb();
  return db.prepare(`
    SELECT * FROM metrics
    WHERE ts >= ? AND ts <= ?
    ORDER BY server_id, ts ASC
  `).all(fromTs, toTs) as MetricRow[];
}

export function deleteOldMetrics(beforeTs: number) {
  const db = getDb();
  db.prepare('DELETE FROM metrics WHERE ts < ?').run(beforeTs);
}

export function walCheckpoint() {
  const db = getDb();
  db.pragma('wal_checkpoint(TRUNCATE)');
}
