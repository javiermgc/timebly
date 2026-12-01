import Fastify, { type FastifyInstance } from 'fastify';
import type { Db } from './db.ts';

export interface AppOptions {
  db: Db;
  staticDir?: string;
  logger?: boolean | { level: string };
  now?: () => number;
}

export function buildApp(opts: AppOptions): FastifyInstance {
  const app = Fastify({ logger: opts.logger ?? false });

  app.get('/healthz', async () => {
    opts.db.prepare('SELECT 1').get();
    return { ok: true };
  });

  return app;
}
