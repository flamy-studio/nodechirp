// SPDX-License-Identifier: Apache-2.0
import path from 'node:path';
import Fastify from 'fastify';
import { Telegraf } from 'telegraf';
import { loadConfig } from './config/loader';
import { initDb, closeDb } from './storage/db';
import { syncServers } from './storage/servers';
import { startChecker, stopChecker } from './checker/scheduler';
import { startCleanupJob, stopCleanupJob } from './cleanup/job';
import { registerIngestRoute } from './ingest/handler';
import { setupBot } from './bot/commands';
import { getTelegramTransport, initTelegramTransport, stopTelegramTransport } from './bot/telegramTransport';
import { createLogger, initLogger } from './logger/logger';
import { formatStartupPrecheckMessage, runStartupPrecheck } from './startup/precheck';
import { createTelegramAlertSink } from './alerts/sink';

const logger = createLogger('app');
async function main() {
  if (process.platform !== 'win32') process.umask(0o077);
  initLogger();
  const config = loadConfig(process.env.CONFIG_PATH ?? path.resolve('config.yml'));
  initDb(config);
  syncServers(config.nodes);
  const bot = new Telegraf(config.telegram.bot_token);
  const sink = config.telegram.enabled ? createTelegramAlertSink() : {send: async () => {}};
  if (config.telegram.enabled) { initTelegramTransport(bot.telegram, config); setupBot(bot, sink); }
  let stopping = false;
  let ready = false;
  let telegram: 'up'|'down'|'starting'|'disabled' = config.telegram.enabled ? 'starting':'disabled';
  let precheck: 'running'|'pass'|'warn'|'fail' = 'running';
  let retry: ReturnType<typeof setTimeout> | undefined;
  const app = Fastify({logger:false, bodyLimit:4096, requestTimeout:15000, trustProxy:false});
  app.setErrorHandler((err, _request, reply) => {
    const status = typeof err === 'object' && err !== null && 'statusCode' in err ? err.statusCode : undefined;
    const code = typeof status === 'number' && Number.isInteger(status) && status >= 400 && status < 500 ? status : 500;
    if (code === 500) logger.error('HTTP request failed',{},err);
    return reply.code(code).send({error: code === 500 ? 'Internal error' : 'Invalid request'});
  });
  registerIngestRoute(app, () => ({status: (telegram === 'up' || telegram === 'disabled') && precheck === 'pass' ? 'ok':'degraded', readiness:ready?'ready':'starting', telegram, precheck}));
  const addr = config.http.listen_addr;
  const idx = addr.lastIndexOf(':');
  await app.listen({host:addr.slice(0,idx).replace(/^\[|\]$/g,''), port:Number(addr.slice(idx+1))});
  async function shutdown(code=0) {
    if (stopping) return;
    stopping = true; ready=false; clearTimeout(retry);
    const force = setTimeout(() => process.exit(1), 10000); force.unref();
    stopChecker(); stopCleanupJob(); stopTelegramTransport();
    try { bot.stop('shutdown'); } catch { /* polling not started */ }
    try { await app.close(); closeDb(); } catch { code=1; }
    process.exit(code);
  }
  process.once('SIGTERM', () => void shutdown());
  process.once('SIGINT', () => void shutdown());
  async function startBot() {
    if (stopping) return;
    telegram='starting';
    try {
      if (config.startup.precheck.enabled) {
        const report = await runStartupPrecheck({config, telegram:bot.telegram, transportReady:true});
        if (stopping) return;
        precheck=report.overall;
        logger.info('Startup precheck finished', {overall:report.overall, items:report.items});
        if (report.shouldFailStartup) { await shutdown(1); return; }
        if (config.startup.precheck.notify_chat) void getTelegramTransport().sendText(config.telegram.chat_id, formatStartupPrecheckMessage(report,config)).catch(err => logger.warn('Precheck notification failed',{},err));
      } else precheck='pass';
      if (stopping) return;
      // onLaunch means initialization succeeded, not a guarantee of subsequent polling.
      await bot.launch({allowedUpdates:['message']}, () => { telegram='up'; logger.info('Telegram initialized'); });
      if (!stopping) throw new Error('Polling ended');
    } catch (err) {
      if (stopping) return;
      telegram='down'; logger.error('Telegram polling failed',{},err);
      retry=setTimeout(() => void startBot(),30000);
    }
  }
  startCleanupJob(config);
  startChecker(config,sink);
  ready=true;
  if (config.telegram.enabled) void startBot(); else precheck='pass';
}
process.on('unhandledRejection', err => {logger.error('Unhandled rejection',{},err); process.exit(1);});
process.on('uncaughtException', err => {logger.error('Uncaught exception',{},err); process.exit(1);});
main().catch(err => {logger.error('Fatal application error',{},err); process.exit(1);});
