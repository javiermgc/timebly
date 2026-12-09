import path from 'node:path';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance } from 'fastify';
import {
  hasZodFastifySchemaValidationErrors,
  serializerCompiler,
  validatorCompiler,
} from 'fastify-type-provider-zod';
import type { Db } from './db.ts';
import { EventHub } from './events.ts';
import { PushService, type Sender } from './push.ts';
import { exportRoutes } from './routes/export.ts';
import { pushRoutes } from './routes/push.ts';
import { syncRoutes } from './routes/sync.ts';
import { ServerStore } from './store.ts';

export interface AppOptions {
  db: Db;
  staticDir?: string;
  logger?: boolean | { level: string };
  trustProxy?: boolean;
  now?: () => number;
  /** Web Push: VAPID subject, a sender stub for tests, and whether to run the 30 s notification loop. */
  push?: { subject?: string; sender?: Sender; schedule?: boolean };
}

export function buildApp(opts: AppOptions): FastifyInstance {
  const app = Fastify({
    logger: opts.logger ?? false,
    trustProxy: opts.trustProxy ?? true,
    bodyLimit: 5 * 1024 * 1024,
  });
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  const store = new ServerStore(opts.db);
  const hub = new EventHub();
  const now = opts.now ?? Date.now;
  const push = new PushService(store, opts.push);
  if (opts.push?.schedule) push.start(30_000, (e) => app.log.error(e));
  app.decorate('store', store);
  app.decorate('push', push);
  app.addHook('onClose', async () => {
    hub.close();
    push.stop();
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
  app.register(exportRoutes(store, hub, now));
  app.register(pushRoutes(push));

  if (opts.staticDir) {
    const root = path.resolve(opts.staticDir);
    app.register(fastifyStatic, {
      root,
      wildcard: false,
      index: false,
      cacheControl: false,
      setHeaders: (reply, file) => {
        const rel = path.relative(root, file);
        (reply as unknown as { header: (k: string, v: string) => void }).header(
          'Cache-Control',
          rel.startsWith(`assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache',
        );
      },
    });
  }

  app.setNotFoundHandler((req, reply) => {
    // App routes: anything asking for HTML, or an extension-less path such as "/" (curl, probes).
    const pathname = req.url.split('?')[0]!;
    const wantsHtml =
      req.method === 'GET' && ((req.headers.accept ?? '').includes('text/html') || !path.extname(pathname));
    if (opts.staticDir && wantsHtml && !pathname.startsWith('/api/') && pathname !== '/healthz') {
      return reply.header('Cache-Control', 'no-cache').sendFile('index.html');
    }
    return reply.code(404).send({ error: 'not_found' });
  });

  return app;
}

declare module 'fastify' {
  interface FastifyInstance {
    store: ServerStore;
    push: PushService;
  }
}
