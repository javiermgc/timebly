import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { PushService } from '../push.ts';

const zSubscription = z.object({
  endpoint: z.url().max(2000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

const validTz = (tz: string) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

export const pushRoutes =
  (push: PushService): FastifyPluginAsync =>
  async (app) => {
    const r = app.withTypeProvider<ZodTypeProvider>();
    r.get('/api/push/key', async () => ({ publicKey: push.publicKey }));
    r.put(
      '/api/push/subscription',
      {
        schema: {
          body: z.object({
            subscription: zSubscription,
            tz: z.string().max(64).refine(validTz, 'unknown time zone'),
          }),
        },
      },
      async (req) => {
        push.subscribe(req.body.subscription, req.body.tz);
        return { ok: true };
      },
    );
    r.delete(
      '/api/push/subscription',
      { schema: { body: z.object({ endpoint: z.string().max(2000) }) } },
      async (req) => {
        push.unsubscribe(req.body.endpoint);
        return { ok: true };
      },
    );
  };
