import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { zPullQuery, zPush } from '../../shared/schemas.ts';
import type { Op } from '../../shared/types.ts';
import type { EventHub } from '../events.ts';
import type { ServerStore } from '../store.ts';
import { applyPush } from '../sync.ts';

const PULL_PAGE = 1000;

export const syncRoutes =
  (store: ServerStore, hub: EventHub, now: () => number): FastifyPluginAsyncZod =>
  async (app) => {
    app.post('/api/sync/push', { schema: { body: zPush } }, async (req) => {
      const before = store.currentSeq();
      const result = applyPush(store, req.body.ops as Op[], now);
      if (result.seq !== before) hub.broadcast(result.seq);
      return result;
    });

    app.get('/api/sync/pull', { schema: { querystring: zPullQuery } }, async (req) =>
      store.changedSince(req.query.since, PULL_PAGE),
    );

    app.get('/api/sync/events', async (req, reply) => {
      reply.hijack();
      hub.add(reply.raw, store.currentSeq());
      req.raw.on('close', () => reply.raw.end());
    });
  };
