import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../server/app.ts';
import { openDb } from '../../server/db.ts';
import { createOp, op, uuid } from '../../shared/test-utils.ts';
import type { Notice, Op } from '../../shared/types.ts';
import { TimeblyDB } from './db.ts';
import { SyncEngine } from './sync.ts';

let n = 0;
const apps: FastifyInstance[] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((a) => a.close()));
});

/** A fetch that talks to an in-process server. */
const serverFetch = (app: FastifyInstance) => {
  const calls: { url: string; body?: { ops: Op[] } }[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ url, body });
    const res = await app.inject({ method: (init?.method ?? 'GET') as 'GET', url, payload: body });
    return new Response(res.body, {
      status: res.statusCode,
      headers: { 'content-type': 'application/json' },
    });
  }) as unknown as typeof fetch;
  return { f, calls };
};

const setup = () => {
  const app = buildApp({ db: openDb(':memory:') });
  apps.push(app);
  const db = new TimeblyDB(`test-${++n}`);
  const { f, calls } = serverFetch(app);
  const engine = new SyncEngine({ db, fetch: f });
  return { app, db, engine, calls, f };
};

describe('local replica', () => {
  it('applies ops immediately and queues them', async () => {
    const { db } = setup();
    const id = uuid();
    await db.applyLocal([createOp(id, { title: 'A' }), op(id, { done: true }, '00000000a:0000:x')]);
    expect(await db.tasks.get(id)).toMatchObject({ title: 'A', done: true });
    expect(await db.outbox.count()).toBe(2);
  });
});

describe('SyncEngine', () => {
  it('pushes the outbox and pulls the merged state', async () => {
    const { db, engine, app } = setup();
    await engine.init();
    const id = uuid();
    await db.applyLocal([createOp(id, { title: 'A' }, engine.tick())]);
    await engine.syncNow();
    expect(await db.outbox.count()).toBe(0);
    expect(engine.status).toBe('synced');
    const pulled = (await app.inject({ url: '/api/sync/pull?since=0' })).json();
    expect(pulled.tasks[0]).toMatchObject({ id, title: 'A' });
    expect(await db.getMeta('lastSeq')).toBe(pulled.seq);
  });

  it('keeps the outbox across reloads and retries after a network failure', async () => {
    const { db, app, f, calls } = setup();
    const failing = new SyncEngine({
      db,
      fetch: (async () => Promise.reject(new TypeError('Failed to fetch'))) as typeof fetch,
    });
    await failing.init();
    const id = uuid();
    const ops = [createOp(id, { title: 'A' }, failing.tick()), op(id, { done: true }, failing.tick())];
    await db.applyLocal(ops);
    await failing.syncNow();
    expect(failing.status).toBe('offline');
    expect(await db.outbox.count()).toBe(2);
    failing.stop();

    const reloaded = new SyncEngine({ db: new TimeblyDB(db.name), fetch: f });
    await reloaded.syncNow();
    expect(await db.outbox.count()).toBe(0);
    const pushed = calls.filter((c) => c.url.includes('push')).flatMap((c) => c.body!.ops.map((o) => o.opId));
    expect(pushed).toEqual(ops.map((o) => o.opId));
    expect((await app.inject({ url: '/api/sync/pull?since=0' })).json().tasks[0]).toMatchObject({
      done: true,
    });
  });

  it('merges remote changes field by field with pending local edits', async () => {
    const phone = setup();
    const desk = new SyncEngine({ db: new TimeblyDB(`desk-${++n}`), fetch: phone.f });
    await phone.engine.init();
    await desk.init();
    const id = uuid();
    await phone.db.applyLocal([createOp(id, { title: 'A' }, phone.engine.tick())]);
    await phone.engine.syncNow();
    await desk.syncNow();

    // desk renames (older clock), phone marks done and renames later
    const deskDb = (desk as unknown as { db: TimeblyDB }).db;
    await deskDb.applyLocal([op(id, { title: 'Desk' }, desk.tick())]);
    await new Promise((r) => setTimeout(r, 5));
    await phone.db.applyLocal([op(id, { title: 'Phone', done: true }, phone.engine.tick())]);
    await desk.syncNow();
    await phone.engine.syncNow();
    await desk.syncNow();
    expect(await phone.db.tasks.get(id)).toMatchObject({ title: 'Phone', done: true });
    expect(await deskDb.tasks.get(id)).toMatchObject({ title: 'Phone', done: true });
  });

  it('hides tombstones and reports notices', async () => {
    const phone = setup();
    const desk = new SyncEngine({ db: new TimeblyDB(`desk-${++n}`), fetch: phone.f });
    await phone.engine.init();
    await desk.init();
    const deskDb = (desk as unknown as { db: TimeblyDB }).db;
    const a = uuid();
    const b = uuid();
    await deskDb.applyLocal([createOp(a, { title: 'A', startMin: 600, lengthMin: 60 }, desk.tick())]);
    await desk.syncNow();
    const notices: Notice[] = [];
    phone.engine.onNotices((ns) => notices.push(...ns));
    await phone.db.applyLocal([
      createOp(b, { title: 'B', startMin: 600, lengthMin: 30 }, phone.engine.tick()),
    ]);
    await phone.engine.syncNow();
    expect(notices).toEqual([{ kind: 'overlap', taskId: b, title: 'B', conflictWith: a }]);
    expect(await phone.db.tasks.get(b)).toMatchObject({ startMin: null });

    await deskDb.applyLocal([op(a, { dropped: true }, desk.tick())]);
    await desk.syncNow();
    await phone.engine.syncNow();
    expect(await phone.db.tasks.get(a)).toMatchObject({ dropped: true });
  });

  it('resyncs fully when the server rejects an op', async () => {
    const { db, engine } = setup();
    await engine.init();
    await db.applyLocal([
      { opId: uuid(), hlc: engine.tick(), entity: 'settings', fields: { dayEndHour: 10 } },
    ]);
    expect((await db.getSettings()).values.dayEndHour).toBe(10);
    await engine.syncNow();
    expect((await db.getSettings()).values.dayEndHour).toBe(24);
  });

  it('pulls when the event stream announces a newer sequence', async () => {
    const { db, f } = setup();
    let listener: ((e: MessageEvent<string>) => void) | undefined;
    class FakeES {
      addEventListener(_t: string, l: (e: MessageEvent<string>) => void) {
        listener = l;
      }
      close() {}
    }
    const engine = new SyncEngine({ db, fetch: f, EventSource: FakeES as unknown as typeof EventSource });
    const spy = vi.spyOn(engine, 'syncNow');
    await engine.start();
    await vi.waitFor(() => expect(spy).toHaveBeenCalled());
    spy.mockClear();
    listener!(new MessageEvent('seq', { data: JSON.stringify({ seq: 999 }) }));
    await vi.waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    engine.stop();
  });
});
