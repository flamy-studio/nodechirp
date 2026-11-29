// SPDX-License-Identifier: Apache-2.0
import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { AppConfig } from '../config/schema';

let _db: Database.Database | null = null;

export function initDb(config: AppConfig): Database.Database {
  const dbPath = path.resolve(config.storage.sqlite_path);
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new Database(dbPath);

  if (config.storage.wal_enabled) {
    db.pragma('journal_mode = WAL');
  }
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS servers (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      host TEXT NOT NULL,
      port INTEGER NOT NULL,
      enabled INTEGER NOT NULL,
      token TEXT NOT NULL UNIQUE,
      last_seen INTEGER,
      last_core_check_ts INTEGER,
      last_core_check_ok INTEGER,
      last_core_latency_ms INTEGER,
      last_core_check_reason TEXT,
      fsm_state TEXT NOT NULL DEFAULT 'UNKNOWN',
      fsm_consecutive_ok INTEGER NOT NULL DEFAULT 0,
      fsm_consecutive_fail INTEGER NOT NULL DEFAULT 0,
      health_state TEXT NOT NULL DEFAULT 'UNKNOWN',
      health_consecutive_ok INTEGER NOT NULL DEFAULT 0,
      health_consecutive_degraded INTEGER NOT NULL DEFAULT 0,
      health_last_reason TEXT,
      last_alert_ts INTEGER,
      last_availability_alert_ts INTEGER,
      last_health_alert_ts INTEGER
    );

    CREATE TABLE IF NOT EXISTS metrics (
      ts INTEGER NOT NULL,
      server_id INTEGER NOT NULL,
      cpu REAL,
      ram REAL,
      disk REAL,
      net_rx_total INTEGER,
      net_tx_total INTEGER,
      PRIMARY KEY(ts, server_id)
    );

    CREATE INDEX IF NOT EXISTS idx_metrics_server_ts
      ON metrics(server_id, ts);
  `);

  const serverColumns = db.prepare("PRAGMA table_info(servers)").all() as Array<{ name: string }>;
  const hasColumn = (name: string) => serverColumns.some(c => c.name === name);

  if (!hasColumn('last_core_check_ts')) {
    db.exec('ALTER TABLE servers ADD COLUMN last_core_check_ts INTEGER');
  }

  if (!hasColumn('last_core_check_ok')) {
    db.exec('ALTER TABLE servers ADD COLUMN last_core_check_ok INTEGER');
  }

  if (!hasColumn('fsm_state')) {
    db.exec("ALTER TABLE servers ADD COLUMN fsm_state TEXT NOT NULL DEFAULT 'UNKNOWN'");
  }

  if (!hasColumn('fsm_consecutive_ok')) {
    db.exec('ALTER TABLE servers ADD COLUMN fsm_consecutive_ok INTEGER NOT NULL DEFAULT 0');
  }

  if (!hasColumn('fsm_consecutive_fail')) {
    db.exec('ALTER TABLE servers ADD COLUMN fsm_consecutive_fail INTEGER NOT NULL DEFAULT 0');
  }

  if (!hasColumn('last_core_latency_ms')) {
    db.exec('ALTER TABLE servers ADD COLUMN last_core_latency_ms INTEGER');
  }

  if (!hasColumn('last_core_check_reason')) {
    db.exec('ALTER TABLE servers ADD COLUMN last_core_check_reason TEXT');
  }

  if (!hasColumn('health_state')) {
    db.exec("ALTER TABLE servers ADD COLUMN health_state TEXT NOT NULL DEFAULT 'UNKNOWN'");
  }

  if (!hasColumn('health_consecutive_ok')) {
    db.exec('ALTER TABLE servers ADD COLUMN health_consecutive_ok INTEGER NOT NULL DEFAULT 0');
  }

  if (!hasColumn('health_consecutive_degraded')) {
    db.exec('ALTER TABLE servers ADD COLUMN health_consecutive_degraded INTEGER NOT NULL DEFAULT 0');
  }

  if (!hasColumn('health_last_reason')) {
    db.exec('ALTER TABLE servers ADD COLUMN health_last_reason TEXT');
  }

  if (!hasColumn('last_alert_ts')) {
    db.exec('ALTER TABLE servers ADD COLUMN last_alert_ts INTEGER');
  }

  if (!hasColumn('last_availability_alert_ts')) {
    db.exec('ALTER TABLE servers ADD COLUMN last_availability_alert_ts INTEGER');
  }

  if (!hasColumn('last_health_alert_ts')) {
    db.exec('ALTER TABLE servers ADD COLUMN last_health_alert_ts INTEGER');
  }

  _db = db;
  return db;
}

export function getDb(): Database.Database {
  if (!_db) throw new Error('DB not initialized');
  return _db;
}

export function closeDb(): void {
  _db?.close();
  _db = null;
}
