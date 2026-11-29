// SPDX-License-Identifier: Apache-2.0
import { Telegram } from 'telegraf';
import { AppConfig } from '../config/schema';
import { getDb } from '../storage/db';

export type PrecheckStatus = 'ok' | 'warn' | 'fail';
export type PrecheckOverall = 'pass' | 'warn' | 'fail';

export interface PrecheckItem {
  key: string;
  label: string;
  status: PrecheckStatus;
  details: string;
}

export interface StartupPrecheckReport {
  overall: PrecheckOverall;
  shouldFailStartup: boolean;
  items: PrecheckItem[];
  generatedAt: string;
}

interface RunPrecheckParams {
  config: AppConfig;
  telegram: Telegram;
  transportReady: boolean;
}

function icon(status: PrecheckStatus): string {
  if (status === 'ok') return '✅';
  if (status === 'warn') return '⚠️';
  return '❌';
}

function overallFromItems(items: PrecheckItem[]): PrecheckOverall {
  if (items.some(i => i.status === 'fail')) return 'fail';
  if (items.some(i => i.status === 'warn')) return 'warn';
  return 'pass';
}

export async function runStartupPrecheck({ config, telegram, transportReady }: RunPrecheckParams): Promise<StartupPrecheckReport> {
  const items: PrecheckItem[] = [];
  const precheckCfg = config.startup.precheck;

  // 1) список администраторов
  items.push({
    key: 'admin_config',
    label: 'Admin list configured',
    status: config.telegram.admin_user_ids.length > 0 ? 'ok' : 'fail',
    details: `admin_user_ids=${config.telegram.admin_user_ids.length}`,
  });

  // 2) доступность БД
  try {
    getDb().prepare('SELECT 1').get();
    items.push({ key: 'db', label: 'Database connectivity', status: 'ok', details: 'SELECT 1 passed' });
  } catch (err: any) {
    items.push({
      key: 'db',
      label: 'Database connectivity',
      status: 'fail',
      details: 'Check failed',
    });
  }

  // 3) готовность транспорта
  items.push({
    key: 'transport',
    label: 'Telegram transport initialized',
    status: transportReady ? 'ok' : 'fail',
    details: transportReady ? 'ready' : 'not initialized',
  });

  // 4) доступность Telegram API
  try {
    const me = await telegram.getMe();
    items.push({
      key: 'telegram_api',
      label: 'Telegram API connectivity',
      status: 'ok',
      details: `bot=@${me.username ?? 'unknown'}`,
    });
  } catch (err: any) {
    const status: PrecheckStatus = precheckCfg.fail_on_telegram_unreachable ? 'fail' : 'warn';
    items.push({
      key: 'telegram_api',
      label: 'Telegram API connectivity',
      status,
      details: 'Check failed',
    });
  }

  // 5) доступность целевого чата
  try {
    const chat = await telegram.getChat(config.telegram.chat_id);
    const title = (chat as any)?.title ?? (chat as any)?.username ?? String(config.telegram.chat_id);
    items.push({
      key: 'telegram_chat',
      label: 'Target chat availability',
      status: 'ok',
      details: `chat=${title}`,
    });
  } catch (err: any) {
    const status: PrecheckStatus = precheckCfg.fail_on_chat_unreachable ? 'fail' : 'warn';
    items.push({
      key: 'telegram_chat',
      label: 'Target chat availability',
      status,
      details: 'Check failed',
    });
  }

  const overall = overallFromItems(items);
  const shouldFailStartup = overall === 'fail';

  return {
    overall,
    shouldFailStartup,
    items,
    generatedAt: new Date().toISOString(),
  };
}

export function formatStartupPrecheckMessage(report: StartupPrecheckReport, config: AppConfig): string {
  const overallIcon = report.overall === 'pass' ? '✅' : report.overall === 'warn' ? '⚠️' : '❌';

  const header = [
    `${overallIcon} NodeChirp startup precheck: ${report.overall.toUpperCase()}`,
    `time: ${report.generatedAt}`,
    `chat_id: ${config.telegram.chat_id}`,
    `nodes: ${config.nodes.length}`,
    '',
    'Checks:',
  ];

  const lines = report.items.map(item => `${icon(item.status)} ${item.label} — ${item.details}`);
  return [...header, ...lines].join('\n');
}
