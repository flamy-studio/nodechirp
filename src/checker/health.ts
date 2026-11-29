// SPDX-License-Identifier: Apache-2.0
import { HealthReason } from '../alerts/contracts';
import { MetricRow } from '../storage/metrics';

export interface HealthSnapshot {
  latencyMs: number | null;
  agentAgeSec: number | null;
  cpuPct: number | null;
}

export interface HealthEvaluation {
  degraded: boolean;
  reasons: HealthReason[];
  snapshot: HealthSnapshot;
}

interface EvaluateHealthOptions {
  checkedAt: number;
  latencyMs: number | null;
  lastSeen: number | null;
  latestMetric?: MetricRow;
  slowConnectMs: number;
  agentStaleSec: number;
  ignoreAgentUntilFirstSeen: boolean;
  metricFreshSec: number;
  cpuHighPct: number;
}

const REASON_PRIORITY: Record<HealthReason['code'], number> = {
  agent_stale: 1,
  slow_tcp: 2,
  cpu_high: 3,
};

export function evaluateHealth(options: EvaluateHealthOptions): HealthEvaluation {
  const reasons: HealthReason[] = [];

  const agentAgeSec = options.lastSeen != null ? options.checkedAt - options.lastSeen : null;
  const cpuPct = options.latestMetric?.cpu ?? null;
  const metricAgeSec = options.latestMetric ? options.checkedAt - options.latestMetric.ts : null;

  if (options.latencyMs != null && options.latencyMs >= options.slowConnectMs) {
    reasons.push({
      code: 'slow_tcp',
      latencyMs: options.latencyMs,
      thresholdMs: options.slowConnectMs,
    });
  }

  if (options.lastSeen == null) {
    if (!options.ignoreAgentUntilFirstSeen) {
      reasons.push({
        code: 'agent_stale',
        ageSec: Number.MAX_SAFE_INTEGER,
        thresholdSec: options.agentStaleSec,
      });
    }
  } else if (agentAgeSec != null && agentAgeSec >= options.agentStaleSec) {
    reasons.push({
      code: 'agent_stale',
      ageSec: agentAgeSec,
      thresholdSec: options.agentStaleSec,
    });
  }

  if (
    cpuPct != null &&
    metricAgeSec != null &&
    options.lastSeen != null &&
    metricAgeSec >= 0 && metricAgeSec <= options.metricFreshSec &&
    cpuPct >= options.cpuHighPct
  ) {
    reasons.push({
      code: 'cpu_high',
      valuePct: cpuPct,
      thresholdPct: options.cpuHighPct,
    });
  }

  reasons.sort((a, b) => REASON_PRIORITY[a.code] - REASON_PRIORITY[b.code]);

  return {
    degraded: reasons.length > 0,
    reasons,
    snapshot: {
      latencyMs: options.latencyMs,
      agentAgeSec,
      cpuPct,
    },
  };
}

export function healthReasonCodesToCsv(reasons: HealthReason[]): string | null {
  if (reasons.length === 0) {
    return null;
  }

  return reasons.map(reason => reason.code).join(',');
}
