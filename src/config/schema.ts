// SPDX-License-Identifier: Apache-2.0
import { z } from 'zod';

const NodeConfigSchema = z.object({
  name: z.string().trim().min(1).max(80).regex(/^[a-zA-Z0-9_.-]+$/),
  host: z.string().trim().min(1).max(253).regex(/^[^\s\x00-\x1f]+$/),
  port: z.number().int().min(1).max(65535),
  enabled: z.boolean(),
  token: z.string().min(16).max(512).regex(/^\S+$/),
  interval_sec: z.number().int().positive().max(86400).optional(),
  timeout_sec: z.number().int().positive().max(120).optional(),
  down_after: z.number().int().positive().max(86400).optional(),
  up_after: z.number().int().positive().max(86400).optional(),
  degraded: z.object({
    slow_connect_ms: z.number().int().positive().max(86400).optional(),
    agent_stale_sec: z.number().int().positive().max(86400).optional(),
    cpu_high_pct: z.number().min(0).max(100).optional(),
  }).optional(),
});

export const ConfigSchema = z.object({
  telegram: z.object({
    enabled: z.boolean().default(true),
    bot_token: z.string().min(16).max(512).regex(/^\S+$/),
    chat_id: z.number().int(),
    admin_user_ids: z.array(z.number().int().positive()).min(1, 'telegram.admin_user_ids must contain at least one admin id'),
    rate_limit: z.object({
      global_per_sec: z.number().finite().positive().max(30).default(10),
      chat_per_sec: z.number().finite().positive().max(20).default(2),
      burst: z.number().int().positive().max(100).default(20),
      queue_max: z.number().int().positive().max(1000).default(500),
      retry_max_attempts: z.number().int().positive().max(8).default(5),
      retry_base_ms: z.number().int().positive().max(10000).default(500),
    }).prefault({}),
  }),
  storage: z.object({
    sqlite_path: z.string().min(1),
    wal_enabled: z.boolean().default(true),
  }),
  checker: z.object({
    interval_sec: z.number().int().positive().max(86400).default(30),
    timeout_sec: z.number().int().positive().max(120).default(5),
    down_after: z.number().int().positive().max(86400).default(3),
    up_after: z.number().int().positive().max(86400).default(2),
    alert_cooldown_sec: z.number().int().nonnegative().max(86400).default(300),
    degraded: z.object({
      enabled: z.boolean().default(true),
      slow_connect_ms: z.number().int().positive().max(86400).default(1200),
      degraded_after: z.number().int().positive().max(86400).default(2),
      healthy_after: z.number().int().positive().max(86400).default(2),
      alert_cooldown_sec: z.number().int().nonnegative().max(86400).default(300),
      agent_stale_sec: z.number().int().positive().max(86400).default(180),
      ignore_agent_until_first_seen: z.boolean().default(true),
      metric_fresh_sec: z.number().int().positive().max(86400).default(180),
      cpu_high_pct: z.number().min(0).max(100).default(95),
    }).prefault({}),
  }),
  metrics: z.object({
    retention_hours: z.number().int().positive().max(8760).default(24),
    graph_bucket_sec: z.number().int().positive().max(86400).default(60),
    graph_request_window_hours: z.number().int().positive().max(168).default(6),
    graph_max_concurrent_renders: z.number().int().positive().max(4).default(1),
    graph_user_cooldown_sec: z.number().int().positive().default(15),
  }),
  http: z.object({
    listen_addr: z.string().refine(v => /^(?:[^:\s]+|\[[0-9a-fA-F:]+\]):[0-9]+$/.test(v) && Number(v.slice(v.lastIndexOf(':')+1)) > 0 && Number(v.slice(v.lastIndexOf(':')+1)) <= 65535, "Invalid host:port").default('0.0.0.0:3000'),
    base_path: z.string().regex(/^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/).default('/api'),
  }),
  startup: z.object({
    precheck: z.object({
      enabled: z.boolean().default(true),
      notify_chat: z.boolean().default(true),
      fail_on_telegram_unreachable: z.boolean().default(false),
      fail_on_chat_unreachable: z.boolean().default(false),
    }).prefault({}),
  }).prefault({}),
  nodes: z.array(NodeConfigSchema).max(100),
}).superRefine((cfg, ctx) => {
  if (cfg.telegram.enabled && cfg.telegram.bot_token.startsWith('<')) ctx.addIssue({code: 'custom', path:['telegram','bot_token'], message:'Replace example bot token'});
  for (const node of cfg.nodes) if (node.enabled && node.token.startsWith('REPLACE_WITH_')) ctx.addIssue({code:'custom',path:['nodes'],message:'Replace example node token'});
  for (const key of ['name', 'token'] as const) {
    if (new Set(cfg.nodes.map(n => n[key])).size !== cfg.nodes.length) {
      ctx.addIssue({code: 'custom', path: ['nodes'], message: `Duplicate node ${key}`});
    }
  }
  const buckets = Math.ceil(Math.min(cfg.metrics.retention_hours, cfg.metrics.graph_request_window_hours) * 3600 / cfg.metrics.graph_bucket_sec);
  if (buckets > 5000 || buckets * cfg.nodes.length > 100000) ctx.addIssue({code: 'custom', path: ['metrics'], message: 'Graph bucket budget exceeded'});
});

export type AppConfig = z.infer<typeof ConfigSchema>;
export type NodeConfig = z.infer<typeof NodeConfigSchema>;
