// SPDX-License-Identifier: Apache-2.0
import type { MetricRow } from '../storage/metrics';
export type MetricKey = 'cpu' | 'ram' | 'disk' | 'net_rx' | 'net_tx';

interface BucketPoint {
  ts: number;
  value: number | null;
}

export function bucketize(
  rows: MetricRow[],
  key: MetricKey,
  bucketSec: number,
  fromTs: number,
  toTs: number
): BucketPoint[] {
  if (!Number.isSafeInteger(bucketSec) || bucketSec <= 0 || toTs < fromTs || (toTs-fromTs)/bucketSec > 5000) throw new Error("Invalid graph bucket range");
  const buckets = new Map<number, number[]>();

  // Предзаполнить бакеты
  for (let t = Math.floor(fromTs / bucketSec) * bucketSec; t <= toTs; t += bucketSec) {
    buckets.set(t, []);
  }

  if (key === 'net_rx' || key === 'net_tx') {
    // Для дельт: байты в секунду
    const sorted = [...rows].sort((a, b) => a.ts - b.ts);

    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const curr = sorted[i];
      const deltaTs = curr.ts - prev.ts;
      if (deltaTs <= 0) continue;

      const prevVal = key === 'net_rx' ? prev.net_rx_total : prev.net_tx_total;
      const currVal = key === 'net_rx' ? curr.net_rx_total : curr.net_tx_total;
      if (prevVal == null || currVal == null) continue;

      const deltaBps = (currVal - prevVal) / deltaTs;
      if (deltaBps < 0) continue; // счётчик сброшен, пропускаем

      const bucketTs = Math.floor(curr.ts / bucketSec) * bucketSec;
      if (!buckets.has(bucketTs)) buckets.set(bucketTs, []);
      buckets.get(bucketTs)!.push(deltaBps);
    }
  } else {
    // Для средних значений
    for (const row of rows) {
      const val = row[key as 'cpu' | 'ram' | 'disk'];
      if (val == null) continue;
      const bucketTs = Math.floor(row.ts / bucketSec) * bucketSec;
      if (!buckets.has(bucketTs)) buckets.set(bucketTs, []);
      buckets.get(bucketTs)!.push(val);
    }
  }

  const result: BucketPoint[] = [];
  for (const [ts, vals] of [...buckets.entries()].sort((a, b) => a[0] - b[0])) {
    result.push({
      ts,
      value: vals.length > 0 ? vals.reduce((s, v) => s + v, 0) / vals.length : null,
    });
  }
  return result;
}
