import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/server/app.ts';
import { openDb } from '../../src/server/db.ts';
import type { Sender } from '../../src/server/push.ts';
import { createOp, hlcAt, uuid } from '../../src/shared/test-utils.ts';

let app: FastifyInstance;
afterEach(async () => app?.close());

const sub = (n: number) => ({
  endpoint: `https://push.example.com/${n}`,
  keys: { p256dh: 'BKey', auth: 'auth' },
});
const put = (body: object) => app.inject({ method: 'PUT', url: '/api/push/subscription', payload: body });

describe('push API', () => {
  it('keeps one VAPID key pair across restarts', async () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tb-push-')), 'db.sqlite');
    app = buildApp({ db: openDb(file) });
    const first = (await app.inject({ method: 'GET', url: '/api/push/key' })).json().publicKey as string;
    expect(first).toMatch(/^[A-Za-z0-9_-]{80,}$/);
    await app.close();
    app = buildApp({ db: openDb(file) });
    expect((await app.inject({ method: 'GET', url: '/api/push/key' })).json().publicKey).toBe(first);
  });

  it('stores, updates and removes device subscriptions', async () => {
    app = buildApp({ db: openDb(':memory:') });
    expect((await put({ subscription: sub(1), tz: 'Europe/Madrid' })).statusCode).toBe(200);
    await put({ subscription: sub(2), tz: 'Europe/Madrid' });
    await put({ subscription: sub(1), tz: 'Atlantic/Canary' });
    expect(app.push.subscriptions().map((s) => [s.sub.endpoint, s.tz])).toEqual([
      ['https://push.example.com/1', 'Atlantic/Canary'],
      ['https://push.example.com/2', 'Europe/Madrid'],
    ]);
    await app.inject({
      method: 'DELETE',
      url: '/api/push/subscription',
      payload: { endpoint: sub(2).endpoint },
    });
    expect(app.push.subscriptions()).toHaveLength(1);
  });

  it('rejects unknown time zones and malformed subscriptions', async () => {
    app = buildApp({ db: openDb(':memory:') });
    expect((await put({ subscription: sub(1), tz: 'Mars/Olympus' })).statusCode).toBe(400);
    expect((await put({ subscription: { endpoint: 'nope' }, tz: 'Europe/Madrid' })).statusCode).toBe(400);
  });

  it('sends due notifications once to every device and drops gone subscriptions', async () => {
    const sent: [string, string][] = [];
    const sender: Sender = vi.fn(async (s, payload) => {
      if (s.endpoint.endsWith('/gone')) throw Object.assign(new Error('gone'), { statusCode: 410 });
      sent.push([s.endpoint, payload]);
    });
    app = buildApp({ db: openDb(':memory:'), push: { sender } });
    await app.inject({
      method: 'POST',
      url: '/api/sync/push',
      payload: {
        clientId: 'phone',
        ops: [
          createOp(uuid(1), { title: 'Gimnasio', startMin: 1140, lengthMin: 60 }, hlcAt(1_796_000_000_000)),
        ],
      },
    });
    await put({ subscription: sub(1), tz: 'Europe/Madrid' });
    await put({
      subscription: { ...sub(9), endpoint: 'https://push.example.com/gone' },
      tz: 'Europe/Madrid',
    });

    const at = new Date('2026-12-01T18:00:10Z'); // 19:00 in Madrid
    const due = await app.push.tick(at);
    expect(due.map((d) => d.title)).toEqual(['Empieza «Gimnasio»']);
    expect(sent).toHaveLength(1);
    expect(JSON.parse(sent[0]![1])).toEqual({
      title: 'Empieza «Gimnasio»',
      body: '19:00–20:00',
      tag: `box:${uuid(1)}:2026-12-01:1140`,
    });
    expect(app.push.subscriptions().map((s) => s.sub.endpoint)).toEqual(['https://push.example.com/1']);

    expect(await app.push.tick(new Date('2026-12-01T18:00:40Z'))).toEqual([]);
    expect(sent).toHaveLength(1);
  });
});
