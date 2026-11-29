// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateHealth, healthReasonCodesToCsv } from './health';

test('health evaluation marks degraded for slow tcp', () => {
  const result = evaluateHealth({
    checkedAt: 1_000,
    latencyMs: 1_500,
    lastSeen: 990,
    slowConnectMs: 1_200,
    agentStaleSec: 180,
    ignoreAgentUntilFirstSeen: true,
    metricFreshSec: 180,
    cpuHighPct: 95,
  });

  assert.equal(result.degraded, true);
  assert.equal(result.reasons[0]?.code, 'slow_tcp');
});

test('health evaluation ignores missing last_seen when ignore flag enabled', () => {
  const result = evaluateHealth({
    checkedAt: 1_000,
    latencyMs: 100,
    lastSeen: null,
    slowConnectMs: 1_200,
    agentStaleSec: 180,
    ignoreAgentUntilFirstSeen: true,
    metricFreshSec: 180,
    cpuHighPct: 95,
  });

  assert.equal(result.degraded, false);
});

test('health evaluation includes cpu_high only for fresh metric', () => {
  const result = evaluateHealth({
    checkedAt: 1_000,
    latencyMs: 100,
    lastSeen: 990,
    latestMetric: {
      ts: 950,
      server_id: 1,
      cpu: 97.2,
      ram: null,
      disk: null,
      net_rx_total: null,
      net_tx_total: null,
    },
    slowConnectMs: 1_200,
    agentStaleSec: 180,
    ignoreAgentUntilFirstSeen: true,
    metricFreshSec: 180,
    cpuHighPct: 95,
  });

  assert.equal(result.degraded, true);
  assert.equal(result.reasons[0]?.code, 'cpu_high');
  assert.equal(healthReasonCodesToCsv(result.reasons), 'cpu_high');
});
