// SPDX-License-Identifier: Apache-2.0
import { deleteOldMetrics, walCheckpoint } from '../storage/metrics';
import { AppConfig } from '../config/schema';

let _timer: NodeJS.Timeout | null = null;

export function startCleanupJob(config: AppConfig) {
  stopCleanupJob();
  const retentionSec = config.metrics.retention_hours * 3600;
  const intervalMs = 10 * 60 * 1000; // каждые 10 минут

  const run = () => {
    const cutoff = Math.floor(Date.now() / 1000) - retentionSec;
    deleteOldMetrics(cutoff);
    walCheckpoint();
  };

  // Выполнить один раз при старте
  const safeRun = () => { try { run(); } catch { console.error("Metrics cleanup failed"); } };
  safeRun();
  _timer = setInterval(safeRun, intervalMs);
}

export function stopCleanupJob() {
  if (_timer) {
    clearInterval(_timer);
    _timer = null;
  }
}
