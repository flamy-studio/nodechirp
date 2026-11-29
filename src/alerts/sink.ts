// SPDX-License-Identifier: Apache-2.0
import { getConfig } from '../config/loader';
import { createLogger } from '../logger/logger';
import { getTelegramTransport } from '../bot/telegramTransport';
import { AlertEventV1 } from './contracts';
import { renderTelegramAlert } from './renderTelegram';

const logger = createLogger('alert-sink');

export interface AlertSink {
  send(event: AlertEventV1): Promise<void>;
}

export function createTelegramAlertSink(): AlertSink {
  return {
    async send(event: AlertEventV1): Promise<void> {
      const config = getConfig();
      const rendered = renderTelegramAlert(event);
      try {
        await getTelegramTransport().sendText(config.telegram.chat_id, rendered.text);
      } catch (err) {
        logger.error('Telegram alert send failed', { event }, err);
        throw err;
      }
    },
  };
}
