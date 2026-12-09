import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/server/app.ts';
import { openDb } from '../../src/server/db.ts';
import type { Backup, ImportMode, ImportResult } from '../../src/shared/backup.ts';
import { Hlc } from '../../src/shared/hlc.ts';
import type { Op, SettingsRecord, TaskRecord } from '../../src/shared/types.ts';
import { createOp, hlcAt, op, uuid } from '../../src/shared/test-utils.ts';

const NOW = 1_800_000_000_000;
const t = (ms: number) => hlcAt(NOW - 100_000 + ms);
const apps: FastifyInstance[] = [];
const make = () => {
  const app = buildApp({ db: openDb(':memory:'), now: () => NOW });
  apps.push(app);
  return app;
};
afterEach(async () => {
  await Promise.all(apps.splice(0).map((a) => a.close()));
});

const push = (app: FastifyInstance, ops: Op[]) =>
  app.inject({ method: 'POST', url: '/api/sync/push', payload: { clientId: 'c', ops } });
const exportJson = async (app: FastifyInstance) => {
  const res = await app.inject({ method: 'GET', url: '/api/export.json' });
  expect(res.statusCode).toBe(200);
  return res.json<Backup>();
};
const importJson = (app: FastifyInstance, backup: unknown, mode: ImportMode = 'merge') =>
  app.inject({ method: 'POST', url: '/api/import', payload: { mode, backup } });
const pull = async (app: FastifyInstance) =>
  (await app.inject({ method: 'GET', url: '/api/sync/pull?since=0' })).json<{
    tasks: TaskRecord[];
    settings: SettingsRecord;
  }>();
const byId = (tasks: TaskRecord[]) => Object.fromEntries(tasks.map((r) => [r.id, r]));

describe('JSON export', () => {
  it('includes every task with its clocks, discarded ones too, and the settings', async () => {
    const app = make();
    const live = uuid();
    const dropped = uuid();
    await push(app, [
      createOp(live, { title: 'Gimnasio', startMin: 600 }, t(1)),
      createOp(dropped, { title: 'Borrada' }, t(1)),
      op(dropped, { dropped: true }, t(2)),
      { opId: uuid(), hlc: t(3), entity: 'settings', fields: { theme: 'light' } },
    ]);
    const res = await app.inject({ method: 'GET', url: '/api/export.json' });
    expect(res.headers['content-type']).toContain('application/json');
    expect(res.headers['content-disposition']).toBe('attachment; filename="timebly-2027-01-15.json"');
    const backup = res.json<Backup>();
    expect(backup).toMatchObject({
      format: 'timebly-backup',
      version: 1,
      exportedAt: new Date(NOW).toISOString(),
    });
    const tasks = byId(backup.tasks);
    expect(tasks[live]).toMatchObject({ title: 'Gimnasio', startMin: 600, dropped: false });
    expect(tasks[live]!.clocks.title).toBe(t(1));
    expect(tasks[dropped]).toMatchObject({ dropped: true, clocks: { dropped: t(2) } });
    expect(backup.settings.values.theme).toBe('light');
    expect(backup.settings.clocks.theme).toBe(t(3));
  });
});

describe('import', () => {
  it('round-trips a backup into an empty server', async () => {
    const source = make();
    const a = uuid();
    const b = uuid();
    await push(source, [
      createOp(a, { title: 'Propuesta', startMin: 480, lengthMin: 90, top: true }, t(1)),
      createOp(b, { title: 'Dentista', date: '2026-11-30', carried: true, carriedFrom: '2026-11-29' }, t(2)),
      op(b, { done: true }, t(3)),
      { opId: uuid(), hlc: t(4), entity: 'settings', fields: { dayStartHour: 7, snap: 30 } },
    ]);
    const backup = await exportJson(source);

    const target = make();
    const res = await importJson(target, backup, 'merge');
    expect(res.statusCode).toBe(200);
    expect(res.json<ImportResult>()).toMatchObject({
      added: 2,
      updated: 0,
      skipped: 0,
      settings: 'updated',
      notices: [],
    });
    const restored = await exportJson(target);
    expect(byId(restored.tasks)).toEqual(byId(backup.tasks));
    expect(restored.settings).toEqual(backup.settings);
  });

  describe('with a task changed on both sides', () => {
    const setup = async () => {
      const app = make();
      const older = uuid();
      const newer = uuid();
      const fresh = uuid();
      await push(app, [
        createOp(older, { title: 'Local más nueva' }, t(1)),
        createOp(newer, { title: 'Local más vieja' }, t(1)),
      ]);
      const backup = await exportJson(app);
      const rec = byId(backup.tasks);
      // In the file: `older` was renamed before the server's latest edit, `newer` after it.
      rec[older] = { ...rec[older]!, title: 'Fichero viejo', clocks: { ...rec[older]!.clocks, title: t(2) } };
      rec[newer] = { ...rec[newer]!, title: 'Fichero nuevo', clocks: { ...rec[newer]!.clocks, title: t(5) } };
      await push(app, [op(older, { title: 'Local más nueva' }, t(4)), op(newer, { title: 'Local' }, t(3))]);
      const extra = { ...rec[older], id: fresh, title: 'Solo en el fichero' };
      return { app, older, newer, fresh, backup: { ...backup, tasks: [rec[older], rec[newer], extra] } };
    };

    it('merge keeps the most recent version and adds the new tasks', async () => {
      const { app, older, newer, fresh, backup } = await setup();
      const res = await importJson(app, backup, 'merge');
      expect(res.json<ImportResult>()).toMatchObject({ added: 1, updated: 1, skipped: 1 });
      const tasks = byId((await pull(app)).tasks);
      expect(tasks[older]!.title).toBe('Local más nueva');
      expect(tasks[newer]!.title).toBe('Fichero nuevo');
      expect(tasks[fresh]!.title).toBe('Solo en el fichero');
    });

    it('skip leaves existing tasks alone and only adds the new ones', async () => {
      const { app, older, newer, fresh, backup } = await setup();
      const res = await importJson(app, backup, 'skip');
      expect(res.json<ImportResult>()).toMatchObject({ added: 1, updated: 0, skipped: 2 });
      const tasks = byId((await pull(app)).tasks);
      expect(tasks[older]!.title).toBe('Local más nueva');
      expect(tasks[newer]!.title).toBe('Local');
      expect(tasks[fresh]!.title).toBe('Solo en el fichero');
    });
  });

  it('applies settings by mode: merge by clock, skip only fills keys never set', async () => {
    const make2 = async () => {
      const app = make();
      await push(app, [{ opId: uuid(), hlc: t(5), entity: 'settings', fields: { theme: 'dark' } }]);
      return app;
    };
    const backup: Backup = {
      format: 'timebly-backup',
      version: 1,
      exportedAt: new Date(NOW).toISOString(),
      tasks: [],
      settings: {
        values: { theme: 'light', snap: 5 } as Backup['settings']['values'],
        clocks: { theme: t(9), snap: t(1) },
      },
    };
    const merged = await make2();
    expect((await importJson(merged, backup, 'merge')).json<ImportResult>().settings).toBe('updated');
    expect((await pull(merged)).settings.values).toMatchObject({ theme: 'light', snap: 5 });

    const skipped = await make2();
    await importJson(skipped, backup, 'skip');
    expect((await pull(skipped)).settings.values).toMatchObject({ theme: 'dark', snap: 5 });
  });

  it('makes an imported box give way when it overlaps an existing one', async () => {
    const app = make();
    const here = uuid();
    await push(app, [createOp(here, { title: 'Aquí', startMin: 600, lengthMin: 60 }, t(1))]);
    const other = make();
    const there = uuid();
    await push(other, [createOp(there, { title: 'Importada', startMin: 630, lengthMin: 60 }, t(2))]);
    const res = (await importJson(app, await exportJson(other))).json<ImportResult>();
    expect(res.notices).toMatchObject([{ kind: 'overlap', taskId: there }]);
    const tasks = byId((await pull(app)).tasks);
    expect(tasks[here]!.startMin).toBe(600);
    expect(tasks[there]!.startMin).toBeNull();
  });

  it('clamps clocks from the future', async () => {
    const app = make();
    const id = uuid();
    const future = Hlc.format(NOW + 86_400_000, 0, 'x');
    const other = make();
    await push(other, [createOp(id, { title: 'Futuro' }, t(1))]);
    const backup = await exportJson(other);
    backup.tasks[0]!.clocks.title = future;
    await importJson(app, backup);
    const clock = byId((await pull(app)).tasks)[id]!.clocks.title!;
    expect(Hlc.physical(clock)).toBeLessThanOrEqual(NOW + 60_000);
  });

  it.each([
    [{ hello: 'world' }, 'not_backup'],
    [[1, 2], 'not_backup'],
    [{ format: 'timebly-backup', version: 2 }, 'unsupported_version'],
    [{ format: 'timebly-backup', version: 1, exportedAt: 'ayer', tasks: [], settings: {} }, 'invalid'],
  ])('rejects %j as %s without applying anything', async (body, error) => {
    const app = make();
    const res = await importJson(app, body);
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error });
  });

  it('applies nothing when one task in the file is invalid', async () => {
    const other = make();
    await push(other, [
      createOp(uuid(), { title: 'Buena' }, t(1)),
      createOp(uuid(), { title: 'Mala' }, t(1)),
    ]);
    const backup = await exportJson(other);
    backup.tasks[1]!.lengthMin = 7;
    const app = make();
    expect((await importJson(app, backup)).statusCode).toBe(400);
    expect((await pull(app)).tasks).toHaveLength(0);
  });

  it('rejects an unknown mode', async () => {
    const app = make();
    const res = await app.inject({
      method: 'POST',
      url: '/api/import',
      payload: { mode: 'replace', backup: {} },
    });
    expect(res.statusCode).toBe(400);
  });
});
