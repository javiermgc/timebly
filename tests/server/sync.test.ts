import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/server/app.ts';
import { openDb } from '../../src/server/db.ts';
import { Hlc } from '../../src/shared/hlc.ts';
import type { Op, TaskRecord } from '../../src/shared/types.ts';
import { createOp, hlcAt, op, uuid } from '../../src/shared/test-utils.ts';

const NOW = 1_800_000_000_000;
let app: FastifyInstance;
const make = () => (app = buildApp({ db: openDb(':memory:'), now: () => NOW }));
afterEach(async () => app?.close());

const push = async (ops: Op[], clientId = 'phone') => {
  const res = await app.inject({ method: 'POST', url: '/api/sync/push', payload: { clientId, ops } });
  return { status: res.statusCode, body: res.json() };
};
const pull = async (since = 0) =>
  (await app.inject({ method: 'GET', url: `/api/sync/pull?since=${since}` })).json() as {
    seq: number;
    tasks: TaskRecord[];
    settings?: { values: Record<string, unknown> };
    more: boolean;
  };
const task = async (id: string) => (await pull()).tasks.find((t) => t.id === id)!;
const t = (ms: number) => hlcAt(NOW - 100_000 + ms);

describe('sync API', () => {
  it('creates a task and returns it on pull', async () => {
    make();
    const id = uuid();
    const r = await push([createOp(id, { title: 'Gimnasio' }, t(1))]);
    expect(r.status).toBe(200);
    expect(r.body.applied).toHaveLength(1);
    const p = await pull();
    expect(p.tasks).toHaveLength(1);
    expect(p.tasks[0]).toMatchObject({ id, title: 'Gimnasio', startMin: null });
    expect(p.seq).toBeGreaterThanOrEqual(1);
    expect((await pull(p.seq)).tasks).toHaveLength(0);
  });

  it('lets the newer edit win per field even when it arrives first', async () => {
    make();
    const id = uuid();
    await push([createOp(id, { title: 'A' }, t(1))]);
    await push([op(id, { title: 'Desk' }, t(5))], 'desk');
    await push([op(id, { title: 'Phone', done: true }, t(3))]);
    expect(await task(id)).toMatchObject({ title: 'Desk', done: true });
  });

  it('is idempotent by opId', async () => {
    make();
    const id = uuid();
    const ops = [createOp(id, { title: 'A' }, t(1)), op(id, { done: true }, t(2))];
    const first = await push(ops);
    const seq = (await pull()).seq;
    const second = await push(ops);
    expect(second.body.applied).toEqual(first.body.applied);
    expect(second.body.notices).toEqual([]);
    expect((await pull()).seq).toBe(seq);
  });

  it('unboxes the incoming box on a slot conflict, even with an older clock', async () => {
    make();
    const a = uuid();
    const b = uuid();
    await push([createOp(a, { title: 'A', startMin: 600, lengthMin: 60 }, t(5))], 'desk');
    const r = await push([createOp(b, { title: 'B', startMin: 630, lengthMin: 30 }, t(2))]);
    expect(r.body.notices).toEqual([{ kind: 'overlap', taskId: b, title: 'B', conflictWith: a }]);
    expect(await task(b)).toMatchObject({ startMin: null });
    expect(await task(a)).toMatchObject({ startMin: 600 });
  });

  it('removes an incoming fourth star', async () => {
    make();
    const ids = [uuid(), uuid(), uuid(), uuid()];
    await push(ids.slice(0, 3).map((id, i) => createOp(id, { title: `T${i}`, top: true }, t(1 + i))));
    const r = await push([createOp(ids[3]!, { title: 'Four', top: true }, t(9))], 'desk');
    expect(r.body.notices).toEqual([{ kind: 'top_limit', taskId: ids[3], title: 'Four' }]);
    expect(await task(ids[3]!)).toMatchObject({ top: false });
  });

  it('keeps a delete when another device edits the task later', async () => {
    make();
    const id = uuid();
    await push([createOp(id, { title: 'Y' }, t(1))]);
    await push([op(id, { dropped: true }, t(4))], 'desk');
    const r = await push([op(id, { title: 'Y2' }, t(6))]);
    expect(r.body.notices).toEqual([{ kind: 'edited_deleted', taskId: id, title: 'Y2' }]);
    expect(await task(id)).toMatchObject({ dropped: true });
  });

  it('clamps clocks from the future', async () => {
    make();
    const id = uuid();
    await push([createOp(id, { title: 'F' }, hlcAt(NOW + 3_600_000))]);
    expect(Hlc.physical((await task(id)).clocks.title!)).toBeLessThanOrEqual(NOW + 60_000);
  });

  it('unboxes boxes outside a narrowed day range', async () => {
    make();
    const early = uuid();
    const late = uuid();
    await push([
      createOp(early, { title: 'Rutina', date: '2026-12-03', startMin: 420, lengthMin: 60 }, t(1)),
      createOp(late, { title: 'Later', date: '2026-12-03', startMin: 540, lengthMin: 60 }, t(1)),
    ]);
    const r = await push(
      [{ opId: uuid(), hlc: t(3), entity: 'settings', fields: { dayStartHour: 8 } }],
      'desk',
    );
    expect(r.body.notices).toEqual([{ kind: 'out_of_range', taskId: early, title: 'Rutina' }]);
    expect(await task(early)).toMatchObject({ startMin: null });
    expect(await task(late)).toMatchObject({ startMin: 540 });
    expect((await pull()).settings?.values.dayStartHour).toBe(8);
  });

  it('rejects invalid payloads and unknown patches', async () => {
    make();
    const bad = await push([createOp(uuid(), { title: 'A', lengthMin: 17 })]);
    expect(bad.status).toBe(400);
    expect(bad.body.error).toBe('invalid');
    expect((await pull()).tasks).toHaveLength(0);
    const unknown = op(uuid(), { done: true }, t(1));
    const r = await push([unknown]);
    expect(r.body.rejected).toEqual([{ opId: unknown.opId, reason: 'unknown_task' }]);
    const span = await push([{ opId: uuid(), hlc: t(1), entity: 'settings', fields: { dayEndHour: 10 } }]);
    expect(span.body.rejected[0].reason).toBe('invalid_settings');
  });

  it('streams sequence numbers to live clients', async () => {
    make();
    await app.listen({ port: 0, host: '127.0.0.1' });
    const addr = app.server.address() as { port: number };
    const ctrl = new AbortController();
    const res = await fetch(`http://127.0.0.1:${addr.port}/api/sync/events`, { signal: ctrl.signal });
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    const reader = res.body!.getReader();
    await push([createOp(uuid(), { title: 'A' }, t(1))]);
    let text = '';
    while (!text.includes('event: seq')) text += new TextDecoder().decode((await reader.read()).value);
    expect(text).toMatch(/data: \{"seq":\d+\}/);
    ctrl.abort();
  });
});
