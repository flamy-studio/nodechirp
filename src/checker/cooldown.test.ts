// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldSendAvailabilityTransition, shouldSendHealthTransition } from './cooldown';

test('availability: DOWN respects cooldown', () => {
  const shouldSuppress = shouldSendAvailabilityTransition('UP', 'DOWN', 1_000, 950, 120);
  assert.equal(shouldSuppress, false);

  const shouldSend = shouldSendAvailabilityTransition('UP', 'DOWN', 1_000, 800, 120);
  assert.equal(shouldSend, true);
});

test('availability: UP recovery bypasses cooldown', () => {
  const shouldSend = shouldSendAvailabilityTransition('DOWN', 'UP', 1_000, 999, 300);
  assert.equal(shouldSend, true);
});

test('health: DEGRADED respects cooldown and OK bypasses', () => {
  const degradedSuppressed = shouldSendHealthTransition('OK', 'DEGRADED', 1_000, 950, 120);
  assert.equal(degradedSuppressed, false);

  const degradedAllowed = shouldSendHealthTransition('OK', 'DEGRADED', 1_000, 800, 120);
  assert.equal(degradedAllowed, true);

  const recoveryAllowed = shouldSendHealthTransition('DEGRADED', 'OK', 1_000, 999, 300);
  assert.equal(recoveryAllowed, true);
});
