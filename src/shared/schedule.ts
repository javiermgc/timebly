import type { Placed, Settings } from './types.ts';

type Boxed<T extends Placed> = T & { startMin: number };

export const isBoxed = <T extends Placed>(t: T): t is Boxed<T> => t.startMin != null;

export const dayBounds = (s: Settings): [number, number] => [s.dayStartHour * 60, s.dayEndHour * 60];

export const fitsInDay = (startMin: number, lengthMin: number, s: Settings): boolean => {
  const [a, z] = dayBounds(s);
  return startMin >= a && startMin + lengthMin <= z;
};

export const overlaps = (
  a: { startMin: number; lengthMin: number },
  b: { startMin: number; lengthMin: number },
): boolean => a.startMin < b.startMin + b.lengthMin && a.startMin + a.lengthMin > b.startMin;

export const sortedBoxes = <T extends Placed>(tasks: readonly T[]): Boxed<T>[] =>
  tasks.filter(isBoxed).sort((a, b) => a.startMin - b.startMin);

/** First box that would overlap `candidate` (ignores the candidate itself and unboxed tasks). */
export const findOverlap = <T extends Placed>(
  tasks: readonly T[],
  candidate: { id?: string; startMin: number; lengthMin: number },
): Boxed<T> | undefined =>
  sortedBoxes(tasks).find((t) => (candidate.id == null || t.id !== candidate.id) && overlaps(t, candidate));

/**
 * Start minutes where a box of `lengthMin` fits without overlapping. Steps of 30 minutes, or 15 for
 * boxes shorter than 30 so they can fill quarter-hour gaps.
 */
export const freeSlots = (
  tasks: readonly Placed[],
  lengthMin: number,
  s: Settings,
  opts: { fromMin?: number; limit?: number; ignoreId?: string } = {},
): number[] => {
  const [a, z] = dayBounds(s);
  const step = lengthMin < 30 ? 15 : 30;
  const first = Math.max(a, opts.fromMin == null ? a : Math.ceil(opts.fromMin / step) * step);
  const out: number[] = [];
  for (let m = first; m + lengthMin <= z; m += step) {
    if (!findOverlap(tasks, { id: opts.ignoreId, startMin: m, lengthMin })) out.push(m);
    if (opts.limit != null && out.length >= opts.limit) break;
  }
  return out;
};

/** Minutes free from `atMin` until the next box or the end of the day, capped at 120. */
export const freeLength = (tasks: readonly Placed[], atMin: number, s: Settings): number => {
  const next = sortedBoxes(tasks).find((t) => t.startMin >= atMin);
  return Math.min(120, (next ? next.startMin : dayBounds(s)[1]) - atMin);
};

/** Free stretches of at least 30 minutes between boxes. */
export const gaps = (tasks: readonly Placed[], s: Settings): { startMin: number; endMin: number }[] => {
  const [a, z] = dayBounds(s);
  const out: { startMin: number; endMin: number }[] = [];
  let cur = a;
  for (const t of sortedBoxes(tasks)) {
    if (t.startMin - cur >= 30) out.push({ startMin: cur, endMin: t.startMin });
    cur = Math.max(cur, t.startMin + t.lengthMin);
  }
  if (z - cur >= 30) out.push({ startMin: cur, endMin: z });
  return out;
};

export const snap = (min: number, step: number): number => Math.round(min / step) * step;

export const boxesOutside = <T extends Placed>(tasks: readonly T[], s: Settings): Boxed<T>[] =>
  sortedBoxes(tasks).filter((t) => !fitsInDay(t.startMin, t.lengthMin, s));
