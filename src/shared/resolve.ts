import { Hlc } from './hlc.ts';
import { fitsInDay, overlaps } from './schedule.ts';
import type { Notice, Settings, TaskFields, TaskRecord } from './types.ts';

export interface Resolution {
  taskId: string;
  fields: Partial<TaskFields>;
  notice: Notice;
}

const placementClock = (r: TaskRecord) => Hlc.max(r.clocks.startMin, r.clocks.lengthMin, r.clocks.date);

/** Existing records first, then incoming ones; inside each group by clock, then id. */
const byPriority =
  (incoming: ReadonlySet<string>, clock: (r: TaskRecord) => string) => (a: TaskRecord, b: TaskRecord) =>
    Number(incoming.has(a.id)) - Number(incoming.has(b.id)) ||
    Hlc.compare(clock(a), clock(b)) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * Deterministic resolution of domain-rule violations for the records of one date.
 * What is already there stands; the change that arrives later (`incoming`) yields.
 */
export function resolveDay(
  records: TaskRecord[],
  settings: Settings,
  incoming: ReadonlySet<string>,
): Resolution[] {
  const live = records.filter((r) => !r.dropped);
  const out: Resolution[] = [];
  const unboxed = new Set<string>();

  for (const r of live) {
    if (r.startMin != null && !fitsInDay(r.startMin, r.lengthMin, settings)) {
      unboxed.add(r.id);
      out.push({
        taskId: r.id,
        fields: { startMin: null },
        notice: { kind: 'out_of_range', taskId: r.id, title: r.title },
      });
    }
  }

  const kept: (TaskRecord & { startMin: number })[] = [];
  const boxes = live
    .filter((r): r is TaskRecord & { startMin: number } => r.startMin != null && !unboxed.has(r.id))
    .sort(byPriority(incoming, placementClock));
  for (const b of boxes) {
    const hit = kept.find((k) => overlaps(k, b));
    if (hit) {
      out.push({
        taskId: b.id,
        fields: { startMin: null },
        notice: { kind: 'overlap', taskId: b.id, title: b.title, conflictWith: hit.id },
      });
    } else kept.push(b);
  }

  const tops = live.filter((r) => r.top).sort(byPriority(incoming, (r) => r.clocks.top ?? ''));
  for (const t of tops.slice(3)) {
    out.push({
      taskId: t.id,
      fields: { top: false },
      notice: { kind: 'top_limit', taskId: t.id, title: t.title },
    });
  }
  return out;
}
