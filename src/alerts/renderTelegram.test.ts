// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import { renderTelegramAlert } from './renderTelegram';
import { AlertEventV1 } from './contracts';

test('renders availability telegram alert with stable fields', () => {
  const event: AlertEventV1 = {
    version: 1,
    kind: 'availability',
    severity: 'critical',
    occurredAt: 1_700_000_000,
    node: { id: 1, name: 'node_1', host: '192.0.2.10', port: 22 },
    from: 'UP',
    to: 'DOWN',
    probe: {
      type: 'tcp',
      ok: false,
      latencyMs: null,
      reason: 'timeout',
      errorCode: null,
    },
  };

  const rendered = renderTelegramAlert(event);
  assert.match(rendered.text, /availability DOWN/);
  assert.match(rendered.text, /Transition: UP -> DOWN/);
});

test('renders health telegram alert with reasons and snapshot', () => {
  const event: AlertEventV1 = {
    version: 1,
    kind: 'health',
    severity: 'warning',
    occurredAt: 1_700_000_000,
    node: { id: 1, name: 'node-1', host: '192.0.2.10', port: 22 },
    from: 'OK',
    to: 'DEGRADED',
    reasons: [
      { code: 'slow_tcp', latencyMs: 1480, thresholdMs: 1200 },
      { code: 'cpu_high', valuePct: 97.2, thresholdPct: 95 },
    ],
    snapshot: {
      latencyMs: 1480,
      agentAgeSec: 42,
      cpuPct: 97.2,
    },
  };

  const rendered = renderTelegramAlert(event);
  assert.match(rendered.text, /health DEGRADED/);
  assert.match(rendered.text, /Reasons:/);
  assert.match(rendered.text, /Snapshot:/);
});
