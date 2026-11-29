// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import { dispatchAlertWithTimeout } from './dispatch';
import { AlertEventV1 } from '../alerts/contracts';

const baseEvent: AlertEventV1 = {
  version: 1,
  kind: 'availability',
  severity: 'critical',
  occurredAt: 1_700_000_000,
  node: { id: 1, name: 'node-1', host: '192.0.2.10', port: 22 },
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

test('dispatchAlertWithTimeout resolves for successful dispatch', async () => {
  let called = false;
  await dispatchAlertWithTimeout(async () => {
    called = true;
  }, baseEvent, 50);

  assert.equal(called, true);
});

test('dispatchAlertWithTimeout fails when timeout exceeded', async () => {
  await assert.rejects(
    () =>
      dispatchAlertWithTimeout(
        async () => {
          await new Promise(resolve => setTimeout(resolve, 30));
        },
        baseEvent,
        5
      ),
    /timed out/i
  );
});


test('dispatch rejection is handled without a detached rejection', async () => {
  await assert.rejects(dispatchAlertWithTimeout(async () => { throw new Error('send failed'); }, baseEvent, 50), /send failed/);
  await new Promise(resolve => setImmediate(resolve));
});
