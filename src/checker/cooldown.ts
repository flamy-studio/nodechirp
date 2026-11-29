// SPDX-License-Identifier: Apache-2.0
export function shouldSendAvailabilityTransition(
  from: 'UP' | 'DOWN' | 'UNKNOWN',
  to: 'UP' | 'DOWN',
  checkedAt: number,
  lastAvailabilityAlertTs: number | null,
  cooldownSec: number
): boolean {
  if (to === 'UP' && from === 'DOWN') {
    return true;
  }

  if (to === 'DOWN') {
    const lastTs = lastAvailabilityAlertTs ?? 0;
    return checkedAt - lastTs >= cooldownSec;
  }

  return false;
}

export function shouldSendHealthTransition(
  from: 'OK' | 'DEGRADED' | 'UNKNOWN',
  to: 'OK' | 'DEGRADED',
  checkedAt: number,
  lastHealthAlertTs: number | null,
  cooldownSec: number
): boolean {
  if (to === 'OK' && from === 'DEGRADED') {
    return true;
  }

  if (to === 'DEGRADED') {
    const lastTs = lastHealthAlertTs ?? 0;
    return checkedAt - lastTs >= cooldownSec;
  }

  return false;
}
