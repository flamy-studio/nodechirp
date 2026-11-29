// SPDX-License-Identifier: Apache-2.0
import { Telegram } from 'telegraf';
import { AppConfig } from '../config/schema';
import { createLogger } from '../logger/logger';

type BucketState = {
  tokens: number;
  lastRefillMs: number;
};

type TransportTask = {
  chatId: number;
  execute: () => Promise<void>;
  resolve: () => void;
  reject: (err: unknown) => void;
};

const PUMP_INTERVAL_MS = 100;
const logger = createLogger('telegram-transport');

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function refillBucket(bucket: BucketState, ratePerSec: number, capacity: number, nowMs: number): void {
  if (ratePerSec <= 0) {
    bucket.tokens = capacity;
    bucket.lastRefillMs = nowMs;
    return;
  }

  const elapsedSec = Math.max(0, (nowMs - bucket.lastRefillMs) / 1000);
  bucket.tokens = Math.min(capacity, bucket.tokens + elapsedSec * ratePerSec);
  bucket.lastRefillMs = nowMs;
}

function parseRetryAfterMs(err: any): number {
  const retryAfterSec = Number(err?.response?.parameters?.retry_after);
  if (Number.isFinite(retryAfterSec) && retryAfterSec > 0) {
    return Math.floor(retryAfterSec * 1000);
  }

  const description = String(err?.response?.description ?? err?.message ?? '');
  const m = description.match(/retry after\s+(\d+)/i);
  if (m) {
    const sec = Number(m[1]);
    if (Number.isFinite(sec) && sec > 0) {
      return Math.floor(sec * 1000);
    }
  }

  return 0;
}

function isRetryableTelegramError(err: any): boolean {
  const code = err?.code;
  if (code === 'ETIMEDOUT' || code === 'ECONNRESET' || code === 'EAI_AGAIN' || code === 'ENOTFOUND') {
    return true;
  }

  const statusCode = Number(err?.response?.error_code ?? err?.statusCode ?? 0);
  if (statusCode === 429 || statusCode >= 500) {
    return true;
  }

  return false;
}

class TelegramTransport {
  private queue: TransportTask[] = [];
  private pumping = false;
  private stopped = false;
  private blockedUntilMs = 0;
  private timer: NodeJS.Timeout;

  private globalBucket: BucketState;
  private chatBuckets = new Map<number, BucketState>();

  constructor(
    private telegram: Telegram,
    private config: AppConfig
  ) {
    const now = Date.now();
    const burst = this.config.telegram.rate_limit.burst;
    this.globalBucket = { tokens: burst, lastRefillMs: now };
    this.timer = setInterval(() => {
      void this.pump();
    }, PUMP_INTERVAL_MS);
  }

  stop(): void {
    this.stopped = true;
    clearInterval(this.timer);

    while (this.queue.length > 0) {
      const task = this.queue.shift();
      task?.reject(new Error('Telegram transport stopped'));
    }
  }

  sendText(chatId: number, text: string, extra?: Record<string, unknown>): Promise<void> {
    return this.enqueue(chatId, async () => {
      await this.telegram.sendMessage(chatId, text, extra as any);
    });
  }

  sendPhoto(chatId: number, source: Buffer, filename: string, extra?: Record<string, unknown>): Promise<void> {
    return this.enqueue(chatId, async () => {
      await this.telegram.sendPhoto(chatId, { source, filename } as any, extra as any);
    });
  }

  private enqueue(chatId: number, execute: () => Promise<void>): Promise<void> {
    if (this.stopped) {
      return Promise.reject(new Error('Telegram transport is stopped'));
    }

    const maxQueue = this.config.telegram.rate_limit.queue_max;
    if (this.queue.length >= maxQueue) {
      logger.warn('Telegram queue overflow, dropping task', {
        queueSize: this.queue.length,
        maxQueue,
        chatId,
      });
      return Promise.reject(new Error('Telegram queue overflow'));
    }

    return new Promise<void>((resolve, reject) => {
      this.queue.push({ chatId, execute, resolve, reject });
    });
  }

  private ensureChatBucket(chatId: number): BucketState {
    const current = this.chatBuckets.get(chatId);
    if (current) return current;

    const now = Date.now();
    const burst = Math.max(1, this.config.telegram.rate_limit.burst);
    const bucket: BucketState = {
      tokens: burst,
      lastRefillMs: now,
    };
    this.chatBuckets.set(chatId, bucket);
    return bucket;
  }

  private consumeTokens(chatId: number): boolean {
    const now = Date.now();
    if (now < this.blockedUntilMs) {
      return false;
    }

    const rate = this.config.telegram.rate_limit;
    refillBucket(this.globalBucket, rate.global_per_sec, rate.burst, now);

    const chatBucket = this.ensureChatBucket(chatId);
    const chatBurst = Math.max(1, rate.burst);
    refillBucket(chatBucket, rate.chat_per_sec, chatBurst, now);

    if (this.globalBucket.tokens < 1 || chatBucket.tokens < 1) {
      return false;
    }

    this.globalBucket.tokens -= 1;
    chatBucket.tokens -= 1;
    return true;
  }

  private async executeWithRetry(task: TransportTask): Promise<void> {
    const rate = this.config.telegram.rate_limit;
    let lastErr: unknown = null;

    for (let attempt = 1; attempt <= rate.retry_max_attempts; attempt++) {
      if (this.stopped) throw new Error('Telegram transport stopped');
      try {
        await task.execute();
        return;
      } catch (err: any) {
        lastErr = err;
        const retryAfterMs = parseRetryAfterMs(err);
        const retryable = isRetryableTelegramError(err);

        logger.warn('Telegram send attempt failed', {
          attempt,
          maxAttempts: rate.retry_max_attempts,
          retryable,
          retryAfterMs,
          chatId: task.chatId,
          queueSize: this.queue.length,
          code: err?.code ?? null,
          statusCode: err?.response?.error_code ?? err?.statusCode ?? null,
        }, err);

        if (retryAfterMs > 0) this.blockedUntilMs = Date.now() + Math.min(retryAfterMs, 86_400_000);
        if (!retryable || attempt === rate.retry_max_attempts) {
          break;
        }

        const baseDelay = rate.retry_base_ms * Math.pow(2, attempt - 1);
        const jitter = Math.floor(Math.random() * 250);
        const delay = Math.min(86_400_000, Math.max(baseDelay + jitter, retryAfterMs));


        await sleep(delay);
      }
    }

    throw lastErr ?? new Error('Telegram send failed');
  }

  private async pump(): Promise<void> {
    if (this.pumping || this.stopped) {
      return;
    }

    const task = this.queue[0];
    if (!task) {
      return;
    }

    if (!this.consumeTokens(task.chatId)) {
      return;
    }

    this.pumping = true;
    try {
      await this.executeWithRetry(task);
      this.queue.shift();
      task.resolve();
    } catch (err) {
      this.queue.shift();
      task.reject(err);
      logger.error('Telegram task failed permanently', {
        chatId: task.chatId,
        queueSize: this.queue.length,
      }, err);
    } finally {
      this.pumping = false;
    }
  }
}

let _transport: TelegramTransport | null = null;

export function initTelegramTransport(telegram: Telegram, config: AppConfig): void {
  if (_transport) {
    _transport.stop();
  }
  _transport = new TelegramTransport(telegram, config);
}

export function getTelegramTransport(): TelegramTransport {
  if (!_transport) {
    throw new Error('Telegram transport not initialized');
  }
  return _transport;
}

export function stopTelegramTransport(): void {
  if (_transport) {
    _transport.stop();
    _transport = null;
  }
}
