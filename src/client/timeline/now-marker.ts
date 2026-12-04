import type { Task } from '../../shared/types.ts';

/** Radius in px within which the now tag melts into the nearest box (mockup: blur 10 × 5 + 1). */
export const FUSION_RADIUS = 51;

/** Piecewise-linear map from minute to y using `[minute, y]` anchors sorted by minute; clamps at both ends. */
export function interpolateY(anchors: readonly (readonly [number, number])[], now: number): number {
  if (!anchors.length) return 0;
  let y = anchors[0]![1];
  for (let i = 0; i < anchors.length - 1; i++) {
    const [s0, y0] = anchors[i]!;
    const [s1, y1] = anchors[i + 1]!;
    if (now < s0) return y0;
    if (now < s1) return y0 + ((now - s0) / (s1 - s0)) * (y1 - y0);
    y = y1;
  }
  return y;
}

/** 1 when touching, 0 at `radius` px or more. */
export const fusion = (distancePx: number, radiusPx: number = FUSION_RADIUS): number =>
  Math.max(0, Math.min(1, 1 - distancePx / radiusPx));

export interface RowBox {
  id: string;
  top: number;
  bottom: number;
}

/** The row closest to `y` (distance 0 when `y` falls inside it). */
export function nearestRow(
  rows: readonly RowBox[],
  y: number,
): { id: string; distance: number; row: RowBox } | null {
  let best: { id: string; distance: number; row: RowBox } | null = null;
  for (const r of rows) {
    const d = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
    if (!best || d < best.distance) best = { id: r.id, distance: d, row: r };
  }
  return best;
}

/** Colour the now tag takes when it meets a box. Desktop dims past boxes; mobile dims done ones. */
export function markerColor(
  task: Pick<Task, 'color' | 'done' | 'date' | 'startMin' | 'lengthMin'> | undefined,
  kind: 'mobile' | 'desktop',
  nowMin: number,
  today?: string,
): string {
  if (!task) return 'var(--rail)';
  const c = `var(--${task.color})`;
  if (kind === 'mobile') return task.done ? `color-mix(in srgb,${c} 40%,var(--bg))` : c;
  const past =
    task.done ||
    (today != null && task.date < today) ||
    (task.date === today && task.startMin != null && task.startMin + task.lengthMin <= nowMin);
  return past ? `color-mix(in srgb,${c} 56%,var(--s1))` : c;
}

export type Entry<T> = { kind: 'box'; task: T } | { kind: 'gap'; startMin: number; endMin: number };

/** Timeline entries in order: boxes, and free stretches of at least 30 minutes between them. */
export function timelineEntries<T extends Pick<Task, 'startMin' | 'lengthMin'>>(
  boxes: readonly T[],
  dayStart: number,
  dayEnd: number,
): Entry<T>[] {
  const out: Entry<T>[] = [];
  let cur = dayStart;
  for (const t of boxes) {
    const s = t.startMin!;
    if (s - cur >= 30) out.push({ kind: 'gap', startMin: cur, endMin: s });
    out.push({ kind: 'box', task: t });
    cur = Math.max(cur, s + t.lengthMin);
  }
  if (dayEnd - cur >= 30) out.push({ kind: 'gap', startMin: cur, endMin: dayEnd });
  return out;
}
