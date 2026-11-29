// SPDX-License-Identifier: Apache-2.0
import { AlertEventV1, HealthReason } from './contracts';

export interface RenderedTelegramAlert {
  text: string;
}

function formatIso(tsSec: number): string {
  return new Date(tsSec * 1000).toISOString();
}

function formatLatency(latencyMs: number | null): string {
  return latencyMs == null ? 'n/a' : `${latencyMs} ms`;
}

function formatCpu(cpuPct: number | null): string {
  return cpuPct == null ? 'n/a' : `${cpuPct.toFixed(1)}%`;
}

function formatReason(reason: HealthReason): string {
  if (reason.code === 'slow_tcp') {
    return `• slow TCP: ${reason.latencyMs} ms >= ${reason.thresholdMs} ms`;
  }

  if (reason.code === 'agent_stale') {
    return `• agent stale: ${reason.ageSec} s >= ${reason.thresholdSec} s`;
  }

  return `• CPU high: ${reason.valuePct.toFixed(1)}% >= ${reason.thresholdPct}%`;
}

export function renderTelegramAlert(event: AlertEventV1): RenderedTelegramAlert {
  const nodeName = event.node.name;
  const host = event.node.host;

  if (event.kind === 'availability') {
    const icon = event.to === 'DOWN' ? '🔴' : '✅';
    const lines = [
      `${icon} ${nodeName} availability ${event.to}`,
      `Host: ${host}:${event.node.port}`,
      `Transition: ${event.from} -> ${event.to}`,
      `Probe: ${event.probe.reason}`,
      `Latency: ${formatLatency(event.probe.latencyMs)}`,
      `Time: ${formatIso(event.occurredAt)}`,
    ];

    if (event.probe.errorCode) {
      lines.splice(4, 0, `Error code: ${event.probe.errorCode}`);
    }

    return {
      text: lines.join('\n'),
    };
  }

  const icon = event.to === 'DEGRADED' ? '⚠️' : '✅';
  const reasons = event.reasons.map(formatReason);

  const lines = [
    `${icon} ${nodeName} health ${event.to}`,
    `Host: ${host}:${event.node.port}`,
    `Transition: ${event.from} -> ${event.to}`,
  ];

  if (reasons.length > 0) {
    lines.push('Reasons:');
    lines.push(...reasons);
  }

  lines.push('Snapshot:');
  lines.push(`• latency: ${formatLatency(event.snapshot.latencyMs)}`);
  lines.push(`• agent age: ${event.snapshot.agentAgeSec == null ? 'n/a' : `${event.snapshot.agentAgeSec} s`}`);
  lines.push(`• cpu: ${formatCpu(event.snapshot.cpuPct)}`);
  lines.push(`Time: ${formatIso(event.occurredAt)}`);

  return {
    text: lines.join('\n'),
  };
}
