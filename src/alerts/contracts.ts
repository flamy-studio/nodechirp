// SPDX-License-Identifier: Apache-2.0
import { AvailabilityState, HealthState } from '../checker/state';
import { TcpCheckResult } from '../checker/tcp';

export type AlertKind = 'availability' | 'health';
export type AlertSeverity = 'critical' | 'warning' | 'info';
export type AlertVersion = 1;

export interface AlertNodeRef {
  id: number;
  name: string;
  host: string;
  port: number;
}

export type HealthReason =
  | {
      code: 'slow_tcp';
      latencyMs: number;
      thresholdMs: number;
    }
  | {
      code: 'agent_stale';
      ageSec: number;
      thresholdSec: number;
    }
  | {
      code: 'cpu_high';
      valuePct: number;
      thresholdPct: number;
    };

export interface AvailabilityAlertEventV1 {
  version: AlertVersion;
  kind: 'availability';
  severity: 'critical' | 'info';
  occurredAt: number;
  node: AlertNodeRef;

  from: AvailabilityState;
  to: Exclude<AvailabilityState, 'UNKNOWN'>;

  probe: {
    type: 'tcp';
    ok: boolean;
    latencyMs: number | null;
    reason: TcpCheckResult['reason'];
    errorCode: string | null;
  };
}

export interface HealthAlertEventV1 {
  version: AlertVersion;
  kind: 'health';
  severity: 'warning' | 'info';
  occurredAt: number;
  node: AlertNodeRef;

  from: HealthState;
  to: Exclude<HealthState, 'UNKNOWN'>;

  reasons: HealthReason[];

  snapshot: {
    latencyMs: number | null;
    agentAgeSec: number | null;
    cpuPct: number | null;
  };
}

export type AlertEventV1 = AvailabilityAlertEventV1 | HealthAlertEventV1;
