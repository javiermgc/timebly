import Fastify, { type FastifyInstance } from 'fastify';
import {
  hasZodFastifySchemaValidationErrors,
  serializerCompiler,
  validatorCompiler,
} from 'fastify-type-provider-zod';
import type { Db } from './db.ts';
import { EventHub } from './events.ts';
import { syncRoutes } from './routes/sync.ts';
import { ServerStore } from './store.ts';

export interface AppOptions {
  db: Db;
  staticDir?: string;
  logger?: boolean | { level: string };
  trustProxy?: boolean;
  now?: () => number;
}

export function buildApp(opts: AppOptions): FastifyInstance {
  const app = Fastify({ logger: opts.logger ?? false, trustProxy: opts.trustProxy ?? true, bodyLimit: 5 * 1024 * 1024 });
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  const store = new ServerStore(opts.db);
  const hub = new EventHub();
  const now = opts.now ?? Date.now;
  app.decorate('store', store);
  app.addHook('onClose', async () => {
    hub.close();
  });

  app.setErrorHandler((err, _req, reply) => {
    if (hasZodFastifySchemaValidationErrors(err)) {
      return reply.code(400).send({ error: 'invalid', issues: err.validation });
    }
    const status = (err as { statusCode?: number }).statusCode ?? 500;
    if (status >= 500) app.log.error(err);
    return reply.code(status).send({ error: status >= 500 ? 'internal' : (err as Error).message });
  });

  app.get('/healthz', async () => {
    opts.db.prepare('SELECT 1').get();
    return { ok: true };
  });
  app.register(syncRoutes(store, hub, now));

  return app;
}

declare module 'fastify' {
  interface FastifyInstance {
    store: ServerStore;
  }
}
