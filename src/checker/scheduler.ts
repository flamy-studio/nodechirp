// SPDX-License-Identifier: Apache-2.0
import { AppConfig, NodeConfig } from '../config/schema';
import { tcpCheck } from './tcp';
import {
  processAvailabilityResult,
  processHealthResult,
  AvailabilityStateEntry,
  HealthStateEntry,
} from './state';
import {
  getServerByName,
  updateCoreCheckSnapshot,
  updateHealthSnapshot,
  updateAvailabilityAlertTs,
  updateHealthAlertTs,
} from '../storage/servers';
import { getLatestMetric } from '../storage/metrics';
import { AlertEventV1 } from '../alerts/contracts';
import { AlertSink } from '../alerts/sink';
import { evaluateHealth, healthReasonCodesToCsv } from './health';
import { shouldSendAvailabilityTransition, shouldSendHealthTransition } from './cooldown';
import { createLogger } from '../logger/logger';
import { dispatchAlertWithTimeout } from './dispatch';

type AlertCallback = (event: AlertEventV1) => Promise<void> | void;

interface NodeSchedule {
  timer: ReturnType<typeof setInterval>;
  inFlight: boolean;
}

const schedules = new Map<string, NodeSchedule>();
const logger = createLogger('checker');
const ALERT_DISPATCH_TIMEOUT_MS = 8_000;

function scheduleNode(node: NodeConfig, config: AppConfig, onAlert: AlertCallback) {
  const intervalMs = (node.interval_sec ?? config.checker.interval_sec) * 1000;
  const timeoutMs = (node.timeout_sec ?? config.checker.timeout_sec) * 1000;
  const downAfter = node.down_after ?? config.checker.down_after;
  const upAfter = node.up_after ?? config.checker.up_after;
  const availabilityAlertCooldownSec = config.checker.alert_cooldown_sec;

  const degradedEnabled = config.checker.degraded.enabled;
  const slowConnectMs = node.degraded?.slow_connect_ms ?? config.checker.degraded.slow_connect_ms;
  const degradedAfter = config.checker.degraded.degraded_after;
  const healthyAfter = config.checker.degraded.healthy_after;
  const healthAlertCooldownSec = config.checker.degraded.alert_cooldown_sec;
  const agentStaleSec = node.degraded?.agent_stale_sec ?? config.checker.degraded.agent_stale_sec;
  const ignoreAgentUntilFirstSeen = config.checker.degraded.ignore_agent_until_first_seen;
  const metricFreshSec = config.checker.degraded.metric_fresh_sec;
  const cpuHighPct = node.degraded?.cpu_high_pct ?? config.checker.degraded.cpu_high_pct;

  const run = async () => {
    const sched = schedules.get(node.name);
    if (!node.enabled || !sched) return;
    if (sched.inFlight) return;

    sched.inFlight = true;

    const checkedAt = Math.floor(Date.now() / 1000);

    try {
      const check = await tcpCheck(node.host, node.port, timeoutMs).catch(() => ({
        ok: false,
        latencyMs: null,
        reason: 'error' as const,
        errorCode: null,
      }));

      if (schedules.get(node.name) !== sched) return;
      const server = getServerByName(node.name);
      if (!server) return;

      const availabilityEntry: AvailabilityStateEntry = {
        state: server.fsm_state,
        consecutiveOk: server.fsm_consecutive_ok,
        consecutiveFail: server.fsm_consecutive_fail,
      };

      const { entry: nextAvailabilityEntry, transition: availabilityTransition } = processAvailabilityResult(
        availabilityEntry,
        check.ok,
        downAfter,
        upAfter
      );

      updateCoreCheckSnapshot(
        server.id,
        checkedAt,
        check.ok,
        check.latencyMs,
        check.ok ? check.reason : `${check.reason}${check.errorCode ? `:${check.errorCode}` : ''}`,
        nextAvailabilityEntry.state,
        nextAvailabilityEntry.consecutiveOk,
        nextAvailabilityEntry.consecutiveFail
      );

      if (availabilityTransition) {
        if (availabilityTransition.to === 'UNKNOWN') {
          return;
        }

        const shouldSend = shouldSendAvailabilityTransition(
          availabilityTransition.from,
          availabilityTransition.to,
          checkedAt,
          server.last_availability_alert_ts,
          availabilityAlertCooldownSec
        );

        if (shouldSend) {
          if (availabilityTransition.to === 'DOWN') {
            updateAvailabilityAlertTs(server.id, checkedAt);
          }

          const event: AlertEventV1 = {
            version: 1,
            kind: 'availability',
            severity: availabilityTransition.to === 'DOWN' ? 'critical' : 'info',
            occurredAt: checkedAt,
            node: {
              id: server.id,
              name: node.name,
              host: node.host,
              port: node.port,
            },
            from: availabilityTransition.from,
            to: availabilityTransition.to,
            probe: {
              type: 'tcp',
              ok: check.ok,
              latencyMs: check.latencyMs,
              reason: check.reason,
              errorCode: check.errorCode,
            },
          };

          await dispatchAlertWithTimeout(onAlert, event, ALERT_DISPATCH_TIMEOUT_MS).catch(err => {
            logger.error('Availability alert dispatch failed', { node: node.name, transition: availabilityTransition }, err);
          });
        }
      }

      if (schedules.get(node.name) !== sched) return;
      if (!degradedEnabled || !check.ok) {
        if (!degradedEnabled || nextAvailabilityEntry.state === 'DOWN') updateHealthSnapshot(server.id, 'UNKNOWN', 0, 0, null);
        return;
      }

      const latestMetric = getLatestMetric(server.id);
      const evalResult = evaluateHealth({
        checkedAt,
        latencyMs: check.latencyMs,
        lastSeen: server.last_seen,
        latestMetric,
        slowConnectMs,
        agentStaleSec,
        ignoreAgentUntilFirstSeen,
        metricFreshSec,
        cpuHighPct,
      });

      const healthEntry: HealthStateEntry = {
        state: server.health_state,
        consecutiveOk: server.health_consecutive_ok,
        consecutiveDegraded: server.health_consecutive_degraded,
      };

      const { entry: nextHealthEntry, transition: healthTransition } = processHealthResult(
        healthEntry,
        evalResult.degraded,
        degradedAfter,
        healthyAfter
      );

      const serializedReasons = healthReasonCodesToCsv(evalResult.reasons);
      updateHealthSnapshot(
        server.id,
        nextHealthEntry.state,
        nextHealthEntry.consecutiveOk,
        nextHealthEntry.consecutiveDegraded,
        serializedReasons
      );

      if (!healthTransition) {
        return;
      }

      if (healthTransition.to === 'UNKNOWN') {
        return;
      }

      if (healthTransition.to === 'DEGRADED') {
        const shouldSend = shouldSendHealthTransition(
          healthTransition.from,
          healthTransition.to,
          checkedAt,
          server.last_health_alert_ts,
          healthAlertCooldownSec
        );

        if (!shouldSend) {
          return;
        }

        updateHealthAlertTs(server.id, checkedAt);
      } else {
        const shouldSend = shouldSendHealthTransition(
          healthTransition.from,
          healthTransition.to,
          checkedAt,
          server.last_health_alert_ts,
          healthAlertCooldownSec
        );

        if (!shouldSend) {
          return;
        }
      }

      const event: AlertEventV1 = {
        version: 1,
        kind: 'health',
        severity: healthTransition.to === 'DEGRADED' ? 'warning' : 'info',
        occurredAt: checkedAt,
        node: {
          id: server.id,
          name: node.name,
          host: node.host,
          port: node.port,
        },
        from: healthTransition.from,
        to: healthTransition.to,
        reasons: evalResult.reasons,
        snapshot: evalResult.snapshot,
      };

      await dispatchAlertWithTimeout(onAlert, event, ALERT_DISPATCH_TIMEOUT_MS).catch(err => {
        logger.error('Health alert dispatch failed', { node: node.name, transition: healthTransition }, err);
      });
    } catch (err) {
      logger.error('Node check failed', {node: node.name}, err);
    } finally {
      sched.inFlight = false;
    }
  };

  const timer = setInterval(run, intervalMs);

  schedules.set(node.name, { timer, inFlight: false });

  // Запустить сразу при старте
  void run();

  return timer;
}

export function startChecker(config: AppConfig, alertSink: AlertSink) {
  const onAlert: AlertCallback = (event) => alertSink.send(event);

  // Очистить существующие расписания
  for (const [, sched] of schedules) {
    clearInterval(sched.timer);
  }
  schedules.clear();

  for (const node of config.nodes) {
    if (!node.enabled) continue;
    const timer = scheduleNode(node, config, onAlert);
    const sched = schedules.get(node.name);
    if (!sched) {
      schedules.set(node.name, { timer, inFlight: false });
    }
  }
}

export function stopChecker() {
  for (const [, sched] of schedules) {
    clearInterval(sched.timer);
  }
  schedules.clear();
}
