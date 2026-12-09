import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Hlc } from '../../shared/hlc.ts';
import { createActions } from './actions.ts';
import { TimeblyDB } from './db.ts';
import { showNotice, useToast } from './toast.ts';

let n = 0;
const setup = () => {
  const db = new TimeblyDB(`actions-${++n}`);
  const hlc = new Hlc('dev');
  const schedule = vi.fn();
  const cue = vi.fn();
  const app = createActions({ db, tick: () => hlc.tick(), schedule, cue });
  return { db, app, schedule, cue };
};
const toast = () => useToast.getState().toast;
beforeEach(() => useToast.setState({ toast: null }));

describe('actions', () => {
  it('adds tasks with round-robin colors and schedules a sync', async () => {
    const { db, app, schedule } = setup();
    const a = await app.addTask('2026-12-01', '  Gimnasio ');
    const b = await app.addTask('2026-12-01', 'Leer');
    expect(await db.tasks.get(a!)).toMatchObject({
      title: 'Gimnasio',
      color: 'coral',
      lengthMin: 30,
      startMin: null,
    });
    expect((await db.tasks.get(b!))?.color).toBe('sky');
    expect(await app.addTask('2026-12-01', '   ')).toBeNull();
    expect(schedule).toHaveBeenCalled();
  });

  it('refuses an overlapping box locally without writing', async () => {
    const { db, app } = setup();
    const a = (await app.addTask('2026-12-01', 'Revisión'))!;
    const b = (await app.addTask('2026-12-01', 'Blog'))!;
    await app.update(a, { startMin: 600, lengthMin: 60 });
    const before = await db.outbox.count();
    expect(await app.update(b, { startMin: 630 })).toBe(false);
    expect(toast()?.message).toBe('Se solaparía con «Revisión».');
    expect(await db.outbox.count()).toBe(before);
    expect(await app.update(b, { startMin: 1380, lengthMin: 90 })).toBe(false);
    expect(toast()?.message).toBe('Elige una hora entre las 05:00 y las 24:00.');
  });

  it('checks duration changes against the next box and the end of the day', async () => {
    const { app } = setup();
    const a = (await app.addTask('2026-12-01', 'A'))!;
    const b = (await app.addTask('2026-12-01', 'B'))!;
    await app.update(a, { startMin: 600, lengthMin: 60 });
    await app.update(b, { startMin: 660, lengthMin: 60 });
    expect(await app.update(a, { lengthMin: 90 })).toBe(false);
    expect(toast()?.message).toBe('Con 1,5 h se solaparía con «B».');
    await app.update(b, { startMin: 1380 });
    expect(await app.update(b, { lengthMin: 90 })).toBe(false);
    expect(toast()?.message).toBe('No cabe antes de las 24:00.');
  });

  it('undoes with fresh ops that restore previous values', async () => {
    const { db, app } = setup();
    const a = (await app.addTask('2026-12-01', 'A'))!;
    await app.update(a, { startMin: 600, lengthMin: 60 }, { undoLabel: 'movida' });
    expect(toast()?.message).toBe('movida');
    await toast()!.action!.run();
    expect(await db.tasks.get(a)).toMatchObject({ startMin: null, lengthMin: 30 });
    const ops = (await db.outbox.toArray()).map((r) => r.op.hlc);
    expect([...ops].sort()).toEqual(ops);
    expect(ops).toHaveLength(3);
  });

  it('enforces the Top 3 limit locally', async () => {
    const { db, app } = setup();
    const ids = [];
    for (const t of ['a', 'b', 'c', 'd']) ids.push((await app.addTask('2026-12-01', t))!);
    for (const id of ids.slice(0, 3)) await app.toggleTop(id);
    const before = await db.outbox.count();
    await app.toggleTop(ids[3]!);
    expect(toast()?.message).toBe('Ya tienes 3 prioridades. Quita una primero.');
    expect(await db.outbox.count()).toBe(before);
  });

  it('moves tasks and offers undo', async () => {
    const { db, app } = setup();
    const a = (await app.addTask('2026-12-01', 'Facturas'))!;
    await app.update(a, { startMin: 600, top: true });
    await app.moveToTomorrow(a);
    expect(await db.tasks.get(a)).toMatchObject({
      date: '2026-12-02',
      startMin: null,
      top: false,
      carried: false,
    });
    expect(toast()?.message).toBe('«Facturas» pasa al miércoles 2');
    await toast()!.action!.run();
    expect(await db.tasks.get(a)).toMatchObject({ date: '2026-12-01', startMin: 600, top: true });

    await app.moveUndoneToNextDay('2026-12-01');
    expect(await db.tasks.get(a)).toMatchObject({ date: '2026-12-02', carried: true, startMin: null });
    expect(toast()?.message).toBe('1 tarea pasa al brain dump del miércoles 2');
  });

  it('keeps the original day when a task is carried several times', async () => {
    const { db, app } = setup();
    const a = (await app.addTask('2026-11-27', 'Facturas'))!;
    await app.pendingToToday(a, '2026-11-28');
    expect(await db.tasks.get(a)).toMatchObject({
      date: '2026-11-28',
      carried: true,
      carriedFrom: '2026-11-27',
    });
    await app.moveUndoneToNextDay('2026-11-28');
    await app.pendingAllToToday([a], '2026-12-01');
    expect(await db.tasks.get(a)).toMatchObject({
      date: '2026-12-01',
      carried: true,
      carriedFrom: '2026-11-27',
    });
    await toast()!.action!.run();
    expect(await db.tasks.get(a)).toMatchObject({ date: '2026-11-29', carriedFrom: '2026-11-27' });
  });

  it('unboxes boxes outside a narrowed range, and undo restores both', async () => {
    const { db, app } = setup();
    const a = (await app.addTask('2026-12-01', 'Rutina de mañana'))!;
    await app.update(a, { startMin: 420, lengthMin: 30 });
    await app.saveSettings({ dayStartHour: 8 });
    expect((await db.getSettings()).values.dayStartHour).toBe(8);
    expect(await db.tasks.get(a)).toMatchObject({ startMin: null });
    expect(toast()?.message).toBe('«Rutina de mañana» queda fuera de 08:00–24:00 y vuelve al brain dump');
    await toast()!.action!.run();
    expect((await db.getSettings()).values.dayStartHour).toBe(5);
    expect(await db.tasks.get(a)).toMatchObject({ startMin: 420 });
  });

  it('restores a task deleted elsewhere from the notice', async () => {
    const { db, app } = setup();
    const a = (await app.addTask('2026-12-01', 'Y'))!;
    await app.drop(a);
    showNotice({ kind: 'edited_deleted', taskId: a, title: 'Y' }, (id) => app.restore(id));
    expect(toast()?.message).toBe('«Y» se eliminó en otro dispositivo');
    expect(toast()?.action?.label).toBe('Recuperar');
    await toast()!.action!.run();
    expect((await db.tasks.get(a))?.dropped).toBe(false);
  });

  it('cues completions and rejected actions', async () => {
    const { app, cue } = setup();
    const a = (await app.addTask('2026-12-01', 'A'))!;
    const b = (await app.addTask('2026-12-01', 'B'))!;
    await app.toggleDone(a);
    expect(cue).toHaveBeenLastCalledWith('taskDone');
    cue.mockClear();
    await app.toggleDone(a);
    expect(cue).not.toHaveBeenCalled();
    await app.update(b, { startMin: 600, lengthMin: 60 });
    await app.toggleDone(b);
    expect(cue).toHaveBeenLastCalledWith('boxDone');
    await app.update(a, { startMin: 630 });
    expect(cue).toHaveBeenLastCalledWith('error');
    const c = (await app.addTask('2026-11-30', 'C'))!;
    await app.pendingDone(c);
    expect(cue).toHaveBeenLastCalledWith('taskDone');
  });
});
