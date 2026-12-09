import { carryPatch } from '../../shared/review.ts';
import { boxesOutside, dayBounds, findOverlap, fitsInDay } from '../../shared/schedule.ts';
import { zTitle } from '../../shared/schemas.ts';
import { addDays } from '../../shared/time.ts';
import {
  PALETTE,
  type Settings,
  type SettingsKey,
  type TaskFields,
  type TaskOp,
  type TaskRecord,
} from '../../shared/types.ts';
import type { TimeblyDB } from './db.ts';
import type { Cue } from './feedback.ts';
import { S } from './strings.ts';
import { showToast } from './toast.ts';

export interface ActionDeps {
  db: TimeblyDB;
  /** Next clock for a local write. */
  tick: () => string;
  /** Asks the sync engine to push soon. */
  schedule: () => void;
  now?: () => Date;
  uuid?: () => string;
  /** Sound/vibration cue for completions and rejected actions. */
  cue?: (c: Cue) => void;
}

export type Fields = Partial<TaskFields>;
export interface UpdateOpts {
  /** Shows a toast with this text and an undo action. */
  undoLabel?: string;
  /** Skip rule checks (moves that unbox and unstar can't break rules). */
  trusted?: boolean;
}

const pick = (r: TaskRecord, keys: (keyof TaskFields)[]): Fields =>
  Object.fromEntries(keys.map((k) => [k, r[k]]));

/** User actions: validate against local state, write ops to the local replica, offer undo. */
export function createActions(deps: ActionDeps) {
  const { db, tick, schedule } = deps;
  const now = deps.now ?? (() => new Date());
  const uuid = deps.uuid ?? (() => crypto.randomUUID());
  const cue = deps.cue ?? (() => undefined);

  const taskOp = (id: string, fields: Fields): TaskOp => ({
    opId: uuid(),
    hlc: tick(),
    entity: 'task',
    id,
    fields,
  });
  const liveOfDate = async (date: string) =>
    (await db.tasks.where('date').equals(date).toArray()).filter((t) => !t.dropped);
  const settings = async () => (await db.getSettings()).values;

  /** Returns an error message when `next` would break a rule on its day, else null. */
  const check = async (current: TaskRecord, fields: Fields): Promise<string | null> => {
    const next = { ...current, ...fields };
    if (next.dropped) return null;
    const s = await settings();
    if (
      next.startMin != null &&
      (fields.startMin !== undefined || fields.lengthMin !== undefined || fields.date !== undefined)
    ) {
      if (!fitsInDay(next.startMin, next.lengthMin, s)) {
        const [a, z] = dayBounds(s);
        return fields.lengthMin !== undefined && fields.startMin === undefined
          ? S.noRoom(z)
          : S.outOfRange(a, z);
      }
      const hit = findOverlap(await liveOfDate(next.date), {
        id: next.id,
        startMin: next.startMin,
        lengthMin: next.lengthMin,
      });
      if (hit)
        return fields.lengthMin !== undefined && fields.startMin === undefined
          ? S.durationOverlap(next.lengthMin, hit.title)
          : S.overlap(hit.title);
    }
    if (next.top && (fields.top === true || (fields.date !== undefined && current.top))) {
      const tops = (await liveOfDate(next.date)).filter((t) => t.top && t.id !== next.id);
      if (tops.length >= 3) return S.topLimit;
    }
    return null;
  };

  const write = async (ops: TaskOp[]) => {
    await db.applyLocal(ops);
    schedule();
  };

  async function updateMany(
    updates: { id: string; fields: Fields }[],
    opts: UpdateOpts = {},
  ): Promise<boolean> {
    const ops: TaskOp[] = [];
    const undo: { id: string; fields: Fields }[] = [];
    for (const u of updates) {
      const rec = await db.tasks.get(u.id);
      if (!rec) continue;
      if (!opts.trusted) {
        const err = await check(rec, u.fields);
        if (err) {
          cue('error');
          showToast(err);
          return false;
        }
      }
      undo.push({ id: u.id, fields: pick(rec, Object.keys(u.fields) as (keyof TaskFields)[]) });
      ops.push(taskOp(u.id, u.fields));
    }
    if (!ops.length) return false;
    await write(ops);
    if (opts.undoLabel)
      showToast(opts.undoLabel, async () => void (await updateMany(undo, { trusted: true })));
    return true;
  }

  const update = (id: string, fields: Fields, opts?: UpdateOpts) => updateMany([{ id, fields }], opts);
  const get = (id: string) => db.tasks.get(id);

  return {
    update,
    updateMany,

    async addTask(date: string, title: string): Promise<string | null> {
      const parsed = zTitle.safeParse(title);
      if (!parsed.success) return null;
      const id = uuid();
      const color = PALETTE[(await db.tasks.count()) % PALETTE.length]!;
      await write([
        {
          opId: uuid(),
          hlc: tick(),
          entity: 'task',
          id,
          fields: { date, title: parsed.data, lengthMin: 30, color, createdAt: now().toISOString() },
        },
      ]);
      return id;
    },

    async rename(id: string, title: string): Promise<boolean> {
      const parsed = zTitle.safeParse(title);
      const rec = await get(id);
      if (!parsed.success || !rec || rec.title === parsed.data) return false;
      return update(id, { title: parsed.data }, { trusted: true });
    },

    async toggleDone(id: string) {
      const rec = await get(id);
      if (!rec) return;
      if ((await update(id, { done: !rec.done }, { trusted: true })) && !rec.done)
        cue(rec.startMin == null ? 'taskDone' : 'boxDone');
    },

    async toggleTop(id: string) {
      const rec = await get(id);
      if (rec) await update(id, { top: !rec.top });
    },

    async drop(id: string) {
      const rec = await get(id);
      if (rec) await update(id, { dropped: true }, { trusted: true, undoLabel: S.dropped(rec.title) });
    },

    async restore(id: string) {
      await update(id, { dropped: false }, { trusted: true });
    },

    async moveToTomorrow(id: string) {
      const rec = await get(id);
      if (!rec) return;
      const next = addDays(rec.date, 1);
      await update(
        id,
        { date: next, startMin: null, top: false },
        { trusted: true, undoLabel: S.toTomorrow(rec.title, next) },
      );
    },

    async moveUndoneToNextDay(date: string) {
      const next = addDays(date, 1);
      const left = (await liveOfDate(date)).filter((t) => !t.done);
      if (!left.length) return;
      await updateMany(
        left.map((t) => ({ id: t.id, fields: carryPatch(t, next) })),
        { trusted: true, undoLabel: S.movedToNextDay(left.length, next) },
      );
    },

    async pendingDone(id: string) {
      if (await update(id, { done: true }, { trusted: true })) cue('taskDone');
    },

    async pendingToToday(id: string, today: string) {
      const rec = await get(id);
      if (rec) await update(id, carryPatch(rec, today), { trusted: true });
    },

    async pendingAllToToday(ids: string[], today: string) {
      const recs = (await db.tasks.bulkGet(ids)).filter((r) => r != null);
      if (!recs.length) return;
      await updateMany(
        recs.map((r) => ({ id: r.id, fields: carryPatch(r, today) })),
        { trusted: true, undoLabel: S.movedToToday(recs.length) },
      );
    },

    /** Saves settings; boxes left outside a narrowed day range go back to the brain dump. */
    async saveSettings(fields: Partial<Settings>): Promise<void> {
      const before = await db.getSettings();
      const next = { ...before.values, ...fields };
      const all = (await db.tasks.toArray()).filter((t) => !t.dropped);
      const outside = boxesOutside(all, next);
      const settingsOp = { opId: uuid(), hlc: tick(), entity: 'settings' as const, fields };
      const unbox = outside.map((t) => taskOp(t.id, { startMin: null }));
      await db.applyLocal([settingsOp, ...unbox]);
      schedule();
      if (outside.length) {
        const [a, z] = dayBounds(next);
        const prev = Object.fromEntries(
          (Object.keys(fields) as SettingsKey[]).map((k) => [k, before.values[k]]),
        ) as Partial<Settings>;
        const msg =
          outside.length === 1 ? S.rangeOne(outside[0]!.title, a, z) : S.rangeMany(outside.length, a, z);
        showToast(msg, async () => {
          await db.applyLocal([
            { opId: uuid(), hlc: tick(), entity: 'settings', fields: prev },
            ...outside.map((t) => taskOp(t.id, { startMin: t.startMin })),
          ]);
          schedule();
        });
      }
    },
  };
}
