// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import { processAvailabilityResult, processHealthResult } from './state';

test('availability transitions to DOWN only after down_after', () => {
  const entry = { state: 'UNKNOWN' as const, consecutiveOk: 0, consecutiveFail: 0 };

  let result = processAvailabilityResult(entry, false, 2, 2);
  assert.equal(result.transition, null);

  result = processAvailabilityResult(entry, false, 2, 2);
  assert.deepEqual(result.transition, { from: 'UNKNOWN', to: 'DOWN' });
});

test('availability transitions to UP after up_after', () => {
  const entry = { state: 'DOWN' as const, consecutiveOk: 0, consecutiveFail: 2 };

  let result = processAvailabilityResult(entry, true, 2, 2);
  assert.equal(result.transition, null);

  result = processAvailabilityResult(entry, true, 2, 2);
  assert.deepEqual(result.transition, { from: 'DOWN', to: 'UP' });
});

test('health transitions to DEGRADED and back to OK with hysteresis', () => {
  const entry = { state: 'UNKNOWN' as const, consecutiveOk: 0, consecutiveDegraded: 0 };

  let result = processHealthResult(entry, true, 2, 2);
  assert.equal(result.transition, null);

  result = processHealthResult(entry, true, 2, 2);
  assert.deepEqual(result.transition, { from: 'UNKNOWN', to: 'DEGRADED' });

  result = processHealthResult(entry, false, 2, 2);
  assert.equal(result.transition, null);

  result = processHealthResult(entry, false, 2, 2);
  assert.deepEqual(result.transition, { from: 'DEGRADED', to: 'OK' });
});
