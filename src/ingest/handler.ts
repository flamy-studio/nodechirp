// SPDX-License-Identifier: Apache-2.0
import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { getServerByToken, updateLastSeen } from '../storage/servers';
import { insertMetric } from '../storage/metrics';
import { getConfig } from '../config/loader';
import { getDb } from '../storage/db';

type HealthProvider = () => {
  status: 'ok' | 'degraded';
  readiness: 'ready' | 'starting';
  telegram: 'up' | 'down' | 'starting' | 'disabled';
  precheck: 'running' | 'pass' | 'warn' | 'fail';
};

export const PayloadSchema = z.object({
  cpu: z.number().finite().min(0).max(100).optional(),
  ram: z.number().finite().min(0).max(100).optional(),
  disk: z.number().finite().min(0).max(100).optional(),
  net_rx_total: z.number().int().nonnegative().optional(),
  net_tx_total: z.number().int().nonnegative().optional(),
  node: z.string().max(80).optional(),
  ts: z.number().int().nonnegative().optional(),
}).strict().refine(p => [p.cpu,p.ram,p.disk,p.net_rx_total,p.net_tx_total].some(v => v !== undefined), "At least one metric required");

export function registerIngestRoute(app: FastifyInstance, getHealth?: HealthProvider) {
  const config = getConfig();
  const basePath = config.http.base_path;

  app.get('/health', async (_request, reply) => {
    const health = getHealth?.() ?? { status: 'ok', readiness: 'ready', telegram: 'up', precheck: 'pass' };

    try {
      getDb().prepare('SELECT 1').get();
    } catch (err: any) {
      return reply.code(503).send({
        status: 'down',
        service: 'nodechirp-core',
        readiness: health.readiness,
        telegram: health.telegram,
        precheck: health.precheck,
        db: 'down',
      });
    }

    const code = health.readiness === 'ready' ? 200 : 503;

    return reply.code(code).send({
      status: health.status,
      service: 'nodechirp-core',
      readiness: health.readiness,
      telegram: health.telegram,
      precheck: health.precheck,
      db: 'up',
    });
  });

  app.get(`${basePath}/health`, async (request, reply) => {
    return app.inject({ method: 'GET', url: '/health' }).then(injected => {
      reply.code(injected.statusCode);
      return injected.json();
    });
  });

  app.post(`${basePath}/ingest`, { bodyLimit: 4096 }, async (request, reply) => {
    // Извлечь токен из заголовка Authorization
    const authHeader = request.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }
    const token = authHeader.slice(7);

    // Найти сервер по токену
    const server = getServerByToken(token);
    if (!server) {
      return reply.code(401).send({ error: 'Invalid token' });
    }

    // Разобрать payload
    const parseResult = PayloadSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.code(400).send({ error: 'Invalid payload', details: parseResult.error.issues });
    }

    const payload = parseResult.data;
    if (payload.node !== undefined && payload.node !== server.name) return reply.code(400).send({error: 'Node mismatch'});
    const ts = Math.floor(Date.now() / 1000);

    // Сохранить метрики
    getDb().transaction(() => {
    insertMetric({
      ts,
      server_id: server.id,
      cpu: payload.cpu ?? null,
      ram: payload.ram ?? null,
      disk: payload.disk ?? null,
      net_rx_total: payload.net_rx_total ?? null,
      net_tx_total: payload.net_tx_total ?? null,
    });

    // Обновить last_seen
    updateLastSeen(server.id, ts);
    })();

    return reply.code(200).send({ ok: true });
  });
}
