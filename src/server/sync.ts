import type { Backup, ImportMode, ImportResult } from '../shared/backup.ts';
import { Hlc } from '../shared/hlc.ts';
import { applyOp, applySettingsOp, mergeRecord, mergeSettings } from '../shared/merge.ts';
import { resolveDay } from '../shared/resolve.ts';
import { validSettings } from '../shared/schemas.ts';
import {
  DEFAULT_SETTINGS,
  TASK_FIELDS,
  type Notice,
  type Op,
  type Settings,
  type SettingsKey,
  type SettingsRecord,
  type TaskOp,
  type TaskRecord,
} from '../shared/types.ts';
import type { ServerStore } from './store.ts';

export interface PushResult {
  seq: number;
  applied: string[];
  rejected: { opId: string; reason: string }[];
  notices: Notice[];
}

/** Fields whose change makes a task "incoming" for conflict resolution. */
const PLACEMENT_FIELDS = ['startMin', 'lengthMin', 'date', 'top'] as const;
const FUTURE_TOLERANCE_MS = 60_000;

/**
 * Applies a batch of ops in one transaction: per-field LWW merge, then deterministic resolution of
 * domain conflicts on every touched date. Idempotent by opId.
 */
export function applyPush(store: ServerStore, ops: Op[], now: () => number): PushResult {
  return store.transaction(() => {
    const hlc = new Hlc(store.nodeId(), now);
    const applied: string[] = [];
    const rejected: PushResult['rejected'] = [];
    const notices: Notice[] = [];
    const changed = new Map<string, TaskRecord>();
    const incoming = new Set<string>();
    const dates = new Set<string>();
    let settings: SettingsRecord | undefined;

    const current = (id: string) => changed.get(id) ?? store.getTask(id);

    for (const raw of ops) {
      if (store.wasApplied(raw.opId)) {
        applied.push(raw.opId);
        continue;
      }
      const stamped = Hlc.clamp(raw.hlc, now() + FUTURE_TOLERANCE_MS);
      hlc.receive(stamped);
      if (raw.entity === 'task') {
        const op: TaskOp = { ...raw, hlc: stamped };
        const before = current(op.id);
        const after = applyOp(before, op);
        if (!after) {
          rejected.push({ opId: op.opId, reason: 'unknown_task' });
          continue;
        }
        if (before?.dropped && after.dropped && op.fields.dropped === undefined) {
          notices.push({ kind: 'edited_deleted', taskId: op.id, title: after.title });
        }
        if (after !== before) {
          changed.set(op.id, after);
          if (before) dates.add(before.date);
          dates.add(after.date);
          if (PLACEMENT_FIELDS.some((f) => op.fields[f] !== undefined && after.clocks[f] === stamped))
            incoming.add(op.id);
        }
      } else {
        const next = applySettingsOp(settings ?? store.getSettings(), { ...raw, hlc: stamped });
        if (!validSettings(next.values)) {
          rejected.push({ opId: raw.opId, reason: 'invalid_settings' });
          continue;
        }
        settings = next;
      }
      store.markApplied(raw.opId);
      applied.push(raw.opId);
    }

    if (settings) for (const d of store.datesWithBoxes()) dates.add(d);
    const effective = (settings ?? store.getSettings()).values;
    notices.push(...resolveDates(store, hlc, { changed, incoming, dates, settings: effective }));

    for (const rec of changed.values()) store.putTask(rec, store.nextSeq());
    if (settings) store.putSettings(settings, store.nextSeq());
    return { seq: store.currentSeq(), applied, rejected, notices };
  });
}

/**
 * Resolves domain conflicts (overlaps, top limit, day range) on every touched date, writing the fixes into
 * `changed` with fresh clocks. Tasks in `incoming` are the ones that give way.
 */
function resolveDates(
  store: ServerStore,
  hlc: Hlc,
  ctx: { changed: Map<string, TaskRecord>; incoming: Set<string>; dates: Set<string>; settings: Settings },
): Notice[] {
  const { changed, incoming, dates, settings } = ctx;
  const notices: Notice[] = [];
  for (const date of dates) {
    const byId = new Map(store.tasksOfDate(date).map((r) => [r.id, r]));
    for (const r of changed.values()) {
      if (r.date === date) byId.set(r.id, r);
      else byId.delete(r.id);
    }
    for (const res of resolveDay([...byId.values()], settings, incoming)) {
      const rec = byId.get(res.taskId)!;
      hlc.receive(Hlc.max(...Object.values(rec.clocks)));
      const next = applyOp(rec, {
        opId: '',
        hlc: hlc.tick(),
        entity: 'task',
        id: rec.id,
        fields: res.fields,
      })!;
      changed.set(rec.id, next);
      byId.set(rec.id, next);
      notices.push(res.notice);
    }
  }
  return notices;
}

const sameRecord = (a: TaskRecord, b: TaskRecord) =>
  TASK_FIELDS.every((f) => a[f] === b[f] && a.clocks[f] === b.clocks[f]);

const sameSettings = (a: SettingsRecord, b: SettingsRecord) =>
  (Object.keys(DEFAULT_SETTINGS) as SettingsKey[]).every(
    (k) => a.values[k] === b.values[k] && a.clocks[k] === b.clocks[k],
  );

/** Clocks from a file are not trusted to be in the past. */
const clampClocks = <K extends string>(clocks: Partial<Record<K, string>>, max: number) =>
  Object.fromEntries(
    Object.entries(clocks).flatMap(([k, c]) => (c ? [[k, Hlc.clamp(c as string, max)]] : [])),
  ) as Partial<Record<K, string>>;

/**
 * Restores a backup in one transaction. Tasks are matched by id: new ones are added with their original
 * clocks; existing ones are left alone (`skip`) or merged field by field, newest write winning (`merge`), which
 * is what every device's sync does too, so the result converges everywhere. Settings follow the same rule:
 * `skip` only fills keys never set here. Domain conflicts are then resolved like a push, imported tasks giving way.
 */
export function applyImport(
  store: ServerStore,
  backup: Backup,
  mode: ImportMode,
  now: () => number,
): ImportResult {
  return store.transaction(() => {
    const maxClock = now() + FUTURE_TOLERANCE_MS;
    const hlc = new Hlc(store.nodeId(), now);
    const changed = new Map<string, TaskRecord>();
    const incoming = new Set<string>();
    const dates = new Set<string>();
    let added = 0;
    let updated = 0;
    let skipped = 0;

    for (const raw of backup.tasks) {
      const rec: TaskRecord = { ...raw, clocks: clampClocks(raw.clocks, maxClock) };
      for (const c of Object.values(rec.clocks)) if (c) hlc.receive(c);
      const before = changed.get(rec.id) ?? store.getTask(rec.id);
      if (!before) {
        added++;
      } else if (mode === 'skip') {
        skipped++;
        continue;
      } else {
        const after = mergeRecord(before, rec);
        if (sameRecord(after, before)) {
          skipped++;
          continue;
        }
        updated++;
        dates.add(before.date);
        Object.assign(rec, after);
      }
      changed.set(rec.id, rec);
      incoming.add(rec.id);
      dates.add(rec.date);
    }

    const current = store.getSettings();
    const imported: SettingsRecord = {
      values: { ...current.values, ...backup.settings.values },
      clocks: clampClocks(backup.settings.clocks, maxClock),
    };
    for (const k of Object.keys(imported.clocks) as SettingsKey[]) {
      if (backup.settings.values[k] === undefined) delete imported.clocks[k];
      else hlc.receive(imported.clocks[k]!);
    }
    let settings: SettingsRecord;
    if (mode === 'merge') settings = mergeSettings(current, imported);
    else {
      settings = { values: { ...current.values }, clocks: { ...current.clocks } };
      for (const k of Object.keys(imported.clocks) as SettingsKey[]) {
        if (current.clocks[k] != null) continue;
        (settings.values as unknown as Record<string, unknown>)[k] = imported.values[k];
        settings.clocks[k] = imported.clocks[k];
      }
    }
    const settingsChanged = validSettings(settings.values) && !sameSettings(settings, current);
    if (settingsChanged) for (const d of store.datesWithBoxes()) dates.add(d);

    const notices = resolveDates(store, hlc, {
      changed,
      incoming,
      dates,
      settings: (settingsChanged ? settings : current).values,
    });

    for (const rec of changed.values()) store.putTask(rec, store.nextSeq());
    if (settingsChanged) store.putSettings(settings, store.nextSeq());
    return {
      added,
      updated,
      skipped,
      settings: settingsChanged ? 'updated' : 'unchanged',
      seq: store.currentSeq(),
      notices,
    };
  });
}
