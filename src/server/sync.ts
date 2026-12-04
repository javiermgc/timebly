import { Hlc } from '../shared/hlc.ts';
import { applyOp, applySettingsOp } from '../shared/merge.ts';
import { resolveDay } from '../shared/resolve.ts';
import { validSettings } from '../shared/schemas.ts';
import type { Notice, Op, SettingsRecord, TaskOp, TaskRecord } from '../shared/types.ts';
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

    for (const date of dates) {
      const byId = new Map(store.tasksOfDate(date).map((r) => [r.id, r]));
      for (const r of changed.values()) {
        if (r.date === date) byId.set(r.id, r);
        else byId.delete(r.id);
      }
      for (const res of resolveDay([...byId.values()], effective, incoming)) {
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

    for (const rec of changed.values()) store.putTask(rec, store.nextSeq());
    if (settings) store.putSettings(settings, store.nextSeq());
    return { seq: store.currentSeq(), applied, rejected, notices };
  });
}
