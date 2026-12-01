import { dayBounds, sortedBoxes } from '../../shared/schedule.ts';
import type { Placed, Settings } from '../../shared/types.ts';

/** px per 30 minutes on the desktop grid. */
export const SLOT = 60;
const K = 30 / SLOT; // minutes per px

export const minToY = (min: number, dayStart: number): number => ((min - dayStart) / 30) * SLOT;

export const boxRect = (t: { startMin: number; lengthMin: number }, dayStart: number) => ({
  top: minToY(t.startMin, dayStart) + 2,
  height: (t.lengthMin / 30) * SLOT - 4,
});

/** Box position in px → snapped `[startMin, lengthMin]`, clamped to the day (mockup gPos). */
export function posFromRect(top: number, height: number, s: Settings): [number, number] {
  const q = s.snap;
  const [a, z] = dayBounds(s);
  const start = Math.max(a, Math.min(z - 15, a + Math.round(((top - 2) * K) / q) * q));
  const len = Math.max(15, Math.round(((height + 4) * K) / q) * q);
  return [start, Math.min(len, z - start)];
}

/** Brain-dump drop at `y` px inside the grid → `[startMin, lengthMin]`; at least 30 minutes, inside the day. */
export function dropPos(y: number, lengthMin: number, s: Settings): [number, number] {
  const [a, z] = dayBounds(s);
  const len = Math.max(30, lengthMin);
  const start = Math.max(a, Math.min(z - len, a + Math.floor((y * K) / s.snap) * s.snap));
  return [start, len];
}

/** Autoscroll speed (px per frame) when the pointer is within `zone` px of the scroller's edges. */
export function edgeVelocity(rect: { top: number; bottom: number }, pointerY: number, zone = 56): number {
  if (pointerY < rect.top + zone) return -Math.ceil((rect.top + zone - pointerY) / 4);
  if (pointerY > rect.bottom - zone) return Math.ceil((pointerY - (rect.bottom - zone)) / 4);
  return 0;
}

/** Initial scrollTop: now (today, inside the day), else the first box, else two hours after the day starts. */
export function initialScroll(tasks: readonly Placed[], nowMin: number | null, s: Settings): number {
  const [a, z] = dayBounds(s);
  const first = sortedBoxes(tasks)[0];
  const m = nowMin != null && nowMin >= a && nowMin < z ? nowMin : first ? first.startMin : a + 120;
  return Math.max(0, minToY(m, a) - 70);
}
