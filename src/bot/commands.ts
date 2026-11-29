// SPDX-License-Identifier: Apache-2.0
import { Telegraf, Context } from 'telegraf';
import { AppConfig } from '../config/schema';
import { getAllServers, getServerByName } from '../storage/servers';
import { getLatestMetric } from '../storage/metrics';
import { renderGraph, MetricKey } from '../graph/renderer';
import { getConfig, reloadConfig } from '../config/loader';
import { syncServers } from '../storage/servers';
import { startChecker, stopChecker } from '../checker/scheduler';
import { createLogger } from '../logger/logger';
import { getTelegramTransport } from './telegramTransport';
import { AlertSink } from '../alerts/sink';
import { startCleanupJob } from '../cleanup/job';

const logger = createLogger('bot');
const graphCooldownByUser = new Map<number, number>();
let activeGraphRenders = 0;

function formatLastSeen(ts: number | null): string {
  if (!ts) return 'never';
  const diff = Math.floor(Date.now() / 1000) - ts;
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

function formatCoreLink(lastCheckTs: number | null, lastCheckOk: number | null): string {
  if (!lastCheckTs || lastCheckOk == null) {
    return 'unknown (no checks yet)';
  }

  const state = lastCheckOk ? 'UP' : 'DOWN';
  return `${state}, ${formatLastSeen(lastCheckTs)}`;
}

function formatLatency(latencyMs: number | null): string {
  if (latencyMs == null) return 'n/a';
  return `${latencyMs} ms`;
}

function parseHealthReasons(raw: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map(part => part.trim())
    .filter(Boolean);
}

function isAdmin(ctx: Context, config: AppConfig): boolean {
  const userId = ctx.from?.id;
  return userId != null && config.telegram.admin_user_ids.includes(userId);
}

function isInAllowedChat(ctx: Context, config: AppConfig): boolean {
  const chatId = ctx.chat?.id;
  return typeof chatId === 'number' && chatId === config.telegram.chat_id;
}

function canUseGeneralCommand(ctx: Context, config: AppConfig): boolean {
  if (isInAllowedChat(ctx, config)) {
    return true;
  }

  return ctx.chat?.type === 'private' && isAdmin(ctx, config);
}

function isCommandUpdate(ctx: Context): boolean {
  const text = (ctx.message as any)?.text;
  return typeof text === 'string' && text.startsWith('/');
}

function commandNameFromText(text: string): string {
  const raw = text.trim().split(/\s+/)[0] ?? '';
  return raw.replace(/^\//, '').split('@')[0] ?? '';
}

function extractArgsFromMessageText(text: string | undefined): string[] {
  if (!text) return [];
  return text.trim().split(/\s+/).slice(1);
}

function getCtxChatId(ctx: Context): number | null {
  const chatId = ctx.chat?.id;
  return typeof chatId === 'number' ? chatId : null;
}

async function sendTextToCtx(ctx: Context, text: string, extra?: Record<string, unknown>): Promise<void> {
  const chatId = getCtxChatId(ctx);
  if (chatId == null) {
    logger.warn('Skip send text: chat id is missing', { userId: ctx.from?.id ?? null });
    return;
  }

  await getTelegramTransport().sendText(chatId, text, extra).catch(err => {
    logger.error('Failed to send text via telegram transport', { chatId }, err);
  });
}

async function sendPhotoToCtx(ctx: Context, source: Buffer, filename: string): Promise<void> {
  const chatId = getCtxChatId(ctx);
  if (chatId == null) {
    logger.warn('Skip send photo: chat id is missing', { userId: ctx.from?.id ?? null });
    return;
  }

  await getTelegramTransport().sendPhoto(chatId, source, filename).catch(err => {
    logger.error('Failed to send photo via telegram transport', { chatId, filename }, err);
  });
}

export function setupBot(bot: Telegraf, alertSink: AlertSink) {
  const ADMIN_ONLY_COMMANDS = new Set(['reload']);

  const handleGraphCommand = async (ctx: Context) => {
    const args = extractArgsFromMessageText((ctx.message as any)?.text);
    const validKeys: MetricKey[] = ['cpu', 'ram', 'disk', 'net_rx', 'net_tx'];
    const config = getConfig();
    const cooldownSec = config.metrics.graph_user_cooldown_sec;
    const userId = ctx.from?.id;

    if (userId != null) {
      const now = Math.floor(Date.now() / 1000);
      const last = graphCooldownByUser.get(userId) ?? 0;
      if (now - last < cooldownSec) {
        const waitSec = cooldownSec - (now - last);
        await sendTextToCtx(ctx, `⏳ Graph cooldown active. Try again in ${waitSec}s.`);
        return;
      }
      for (const [id, ts] of graphCooldownByUser) if (now-ts >= cooldownSec) graphCooldownByUser.delete(id);
      if (graphCooldownByUser.size >= 10000) { await sendTextToCtx(ctx, 'Graph cooldown capacity reached.'); return; }
      graphCooldownByUser.set(userId, now);
    }

    const maxConcurrentRenders = config.metrics.graph_max_concurrent_renders;
    if (activeGraphRenders >= maxConcurrentRenders) {
      await sendTextToCtx(ctx, '⚠️ Graph service is busy now. Try again in a few seconds.');
      return;
    }

    const key: MetricKey = (validKeys.includes(args[0] as MetricKey) ? args[0] : 'cpu') as MetricKey;

    activeGraphRenders += 1;
    // Reserve before any await; queued photos also hold the slot.
    const buf = await renderGraph(key, config)
      .catch(err => {
        logger.error('Graph render failed', { metric: key }, err);
        return null;
      });

    if (!buf) {
      activeGraphRenders -= 1;
      await sendTextToCtx(ctx, '❌ Failed to generate graph.');
      return;
    }

    try { await sendPhotoToCtx(ctx, buf, `${key}.png`); } finally { activeGraphRenders -= 1; }
  };

  bot.use(async (ctx, next) => {
    if (!isCommandUpdate(ctx)) {
      return next();
    }

    const config = getConfig();
    const text = ((ctx.message as any)?.text ?? '') as string;
    const command = commandNameFromText(text).toLowerCase();

    if (ADMIN_ONLY_COMMANDS.has(command)) {
      if (!isAdmin(ctx, config) || !canUseGeneralCommand(ctx, config)) {
        logger.warn('Access denied: admin-only command', {
          command,
          chatId: ctx.chat?.id ?? null,
          userId: ctx.from?.id ?? null,
        });
        return;
      }

      return next();
    }

    if (!canUseGeneralCommand(ctx, config)) {
      logger.warn('Access denied: command policy', {
        command,
        chatId: ctx.chat?.id ?? null,
        userId: ctx.from?.id ?? null,
      });
      return;
    }

    return next();
  });

  // /start — ответ только для администраторов
  bot.start(async (ctx) => {
    await sendTextToCtx(
      ctx,
      [
        '✅ NodeChirp bot active.',
        '',
        'Available commands:',
        '/status',
        '/status <node>',
        '/graph [cpu|ram|disk|net_rx|net_tx]',
        '/reload',
      ].join('\n')
    );
    return;
  });

  // /status — все узлы
  bot.command('status', async (ctx) => {
    const args = extractArgsFromMessageText(ctx.message?.text);

    if (args.length > 0) {
      // /status <node>
      const nodeName = args[0];
      const server = getServerByName(nodeName);
      if (!server || !server.enabled) {
        await sendTextToCtx(ctx, `❌ Node "${nodeName}" not found.`);
        return;
      }

      const state = server.fsm_state;
      const icon = state === 'UP' ? '✅' : state === 'DOWN' ? '🔴' : '❓';
      const healthIcon = server.health_state === 'OK' ? '✅' : server.health_state === 'DEGRADED' ? '⚠️' : '❓';
      const reasons = parseHealthReasons(server.health_last_reason);
      const latestMetric = getLatestMetric(server.id);
      const latestCpu = latestMetric?.cpu ?? null;
      const metricAge = latestMetric ? Math.floor(Date.now() / 1000) - latestMetric.ts : null;
      const metricFreshSec = getConfig().checker.degraded.metric_fresh_sec;
      const cpuText = latestCpu != null && metricAge != null && metricAge <= metricFreshSec ? `${latestCpu.toFixed(1)}%` : 'n/a';
      const line = [
        `${icon} *${server.name}* — ${state} / ${server.health_state}`,
        `  Host: \`${server.host}:${server.port}\``,
        `  Core link (TCP): ${formatCoreLink(server.last_core_check_ts, server.last_core_check_ok)}`,
        `  Latency: ${formatLatency(server.last_core_latency_ms)}`,
        `  Health: ${healthIcon} ${server.health_state}`,
        `  Reasons: ${reasons.length > 0 ? reasons.join(', ') : 'none'}`,
        `  Agent ingest: ${formatLastSeen(server.last_seen)}`,
        `  CPU: ${cpuText}`,
      ].join('\n');
      await sendTextToCtx(ctx, line.replace(/[`*]/g, ''));
      return;
    }

    // Все узлы
    const servers = getAllServers().filter(s => s.enabled);
    if (servers.length === 0) {
      await sendTextToCtx(ctx, 'No nodes configured.');
      return;
    }

    const lines = servers.map(server => {
      const state = server.fsm_state;
      const icon = state === 'UP' ? '✅' : state === 'DOWN' ? '🔴' : '❓';
      const reasons = parseHealthReasons(server.health_last_reason);
      return [
        `${icon} *${server.name}* — ${state} / ${server.health_state}`,
        `  Core link: ${formatCoreLink(server.last_core_check_ts, server.last_core_check_ok)}`,
        `  Latency: ${formatLatency(server.last_core_latency_ms)}`,
        `  Reasons: ${reasons.length > 0 ? reasons.join(', ') : 'none'}`,
        `  Agent ingest: ${formatLastSeen(server.last_seen)}`,
      ].join('\n');
    });

    let chunk = '';
    for (const line of lines) {
      if (chunk.length + line.length + 1 > 3900) { await sendTextToCtx(ctx, chunk); chunk = ''; }
      chunk += (chunk ? '\n' : '') + line.replace(/[`*]/g, '');
    }
    if (chunk) await sendTextToCtx(ctx, chunk);
    return;
  });

  // /graph [метрика]
  bot.command('graph', async (ctx) => {
    await handleGraphCommand(ctx);
    return;
  });

  // /GRAPH [метрика]
  bot.hears(/^\/GRAPH(?:@[\w_]+)?(?:\s+.*)?$/, async (ctx) => {
    await handleGraphCommand(ctx);
    return;
  });

  // /reload (только для администраторов)
  bot.command('reload', async (ctx) => {
    const config = getConfig();
    if (!isAdmin(ctx, config) || !canUseGeneralCommand(ctx, config)) return;
    try {
      const newConfig = reloadConfig(next => syncServers(next.nodes));
      stopChecker();
      startChecker(newConfig, alertSink);
      startCleanupJob(newConfig);
      await sendTextToCtx(ctx, '✅ Config reloaded and checker restarted.');
      return;
    } catch (err: any) {
      await sendTextToCtx(ctx, '❌ Reload failed. Check config and restart for Telegram, storage, HTTP or startup changes.');
      return;
    }
  });
}
