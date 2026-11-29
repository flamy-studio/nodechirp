// SPDX-License-Identifier: Apache-2.0
export type AvailabilityState = 'UP' | 'DOWN' | 'UNKNOWN';
export type HealthState = 'OK' | 'DEGRADED' | 'UNKNOWN';

export interface AvailabilityStateEntry {
  state: AvailabilityState;
  consecutiveOk: number;
  consecutiveFail: number;
}

export interface HealthStateEntry {
  state: HealthState;
  consecutiveOk: number;
  consecutiveDegraded: number;
}

/**
 * Обрабатывает результат проверки и возвращает новое состояние, если оно изменилось (для алертов).
 * Возвращает предыдущее и текущее состояние при переходе, иначе — null.
 */
export function processAvailabilityResult(
  entry: AvailabilityStateEntry,
  success: boolean,
  downAfter: number,
  upAfter: number
): { entry: AvailabilityStateEntry; transition: { from: AvailabilityState; to: AvailabilityState } | null } {
  const prevState = entry.state;

  if (success) {
    entry.consecutiveFail = 0;
    entry.consecutiveOk++;
  } else {
    entry.consecutiveOk = 0;
    entry.consecutiveFail++;
  }

  let newState = entry.state;

  if (entry.state !== 'DOWN' && entry.consecutiveFail >= downAfter) {
    newState = 'DOWN';
  } else if (entry.state !== 'UP' && entry.consecutiveOk >= upAfter) {
    newState = 'UP';
  }

  if (newState !== prevState) {
    entry.state = newState;
    return { entry, transition: { from: prevState, to: newState } };
  }

  return { entry, transition: null };
}

export function processHealthResult(
  entry: HealthStateEntry,
  degraded: boolean,
  degradedAfter: number,
  healthyAfter: number
): { entry: HealthStateEntry; transition: { from: HealthState; to: HealthState } | null } {
  const prevState = entry.state;

  if (degraded) {
    entry.consecutiveOk = 0;
    entry.consecutiveDegraded++;
  } else {
    entry.consecutiveDegraded = 0;
    entry.consecutiveOk++;
  }

  let newState = entry.state;

  if (entry.state !== 'DEGRADED' && entry.consecutiveDegraded >= degradedAfter) {
    newState = 'DEGRADED';
  } else if (entry.state !== 'OK' && entry.consecutiveOk >= healthyAfter) {
    newState = 'OK';
  }

  if (newState !== prevState) {
    entry.state = newState;
    return { entry, transition: { from: prevState, to: newState } };
  }

  return { entry, transition: null };
}
