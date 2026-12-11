import { findOverlap } from '../../shared/schedule.ts';
import { formatDuration, clock, clockParts } from '../../shared/time.ts';
import type { Settings, Task } from '../../shared/types.ts';

/** Measured timeline pieces, in timeline coordinates, top to bottom. */
export type AnchorEntry =
  | { kind: 'row'; top: number; bottom: number; start: number; end: number }
  | {
      kind: 'gap';
      top: number;
      bottom: number;
      labelY: number;
      start: number;
      end: number;
      slots: { y: number; min: number }[];
    };

/** `[y, minute]` pairs ordered top to bottom (mockup mAnch). */
export function buildAnchors(entries: readonly AnchorEntry[]): [number, number][] {
  const out: [number, number][] = [];
  for (const e of entries) {
    out.push([e.top, e.start]);
    if (e.kind === 'gap') {
      out.push([e.labelY, e.start]);
      for (const s of e.slots) out.push([s.y, s.min]);
    }
    out.push([e.bottom, e.end]);
  }
  return out;
}

/** Outside the anchors the scale is 30 minutes per 34 px (one expanded slot). */
const PX_PER_30 = 34;

export function yToMin(A: readonly [number, number][], y: number): number {
  if (!A.length) return 0;
  const [fy, fm] = A[0]!;
  if (y <= fy) return fm - ((fy - y) / PX_PER_30) * 30;
  for (let i = 0; i < A.length - 1; i++) {
    const [y0, m0] = A[i]!;
    const [y1, m1] = A[i + 1]!;
    if (y <= y1) return y1 > y0 ? m0 + ((y - y0) / (y1 - y0)) * (m1 - m0) : m1;
  }
  const [ly, lm] = A[A.length - 1]!;
  return lm + ((y - ly) / PX_PER_30) * 30;
}

export function minToYAnchored(A: readonly [number, number][], m: number): number {
  if (!A.length) return 0;
  const [fy, fm] = A[0]!;
  if (m <= fm) return fy - ((fm - m) / 30) * PX_PER_30;
  for (let i = 0; i < A.length - 1; i++) {
    const [y0, m0] = A[i]!;
    const [y1, m1] = A[i + 1]!;
    if (m <= m1 && m1 > m0) return y0 + ((m - m0) / (m1 - m0)) * (y1 - y0);
  }
  const [ly, lm] = A[A.length - 1]!;
  return ly + ((m - lm) / 30) * PX_PER_30;
}

function measure(tl: HTMLElement): [number, number][] {
  const T = tl.getBoundingClientRect().top;
  const entries: AnchorEntry[] = [];
  for (const el of tl.querySelectorAll<HTMLElement>(':scope > .row:not(.fly), :scope > .gap')) {
    const r = el.getBoundingClientRect();
    const base = {
      top: r.top - T,
      bottom: r.bottom - T,
      start: Number(el.dataset.s),
      end: Number(el.dataset.e),
    };
    if (el.classList.contains('gap')) {
      const q = el.querySelector('.tm')!.getBoundingClientRect();
      const slots = [...el.querySelectorAll<HTMLElement>('.sl2')].map((x) => {
        const b = x.getBoundingClientRect();
        return { y: (b.top + b.bottom) / 2 - T, min: Number(x.dataset.m) };
      });
      entries.push({ kind: 'gap', ...base, labelY: (q.top + q.bottom) / 2 - T, slots });
    } else entries.push({ kind: 'row', ...base });
  }
  return buildAnchors(entries);
}

export interface LongPressOpts {
  getTask: () => Task;
  getTasks: () => readonly Task[];
  getSettings: () => Settings;
  /** Expanded gaps on/off (the timeline re-renders with `exp` and the row with `orig`). */
  onStart: () => void;
  /** Released: the chosen start, and the box it would overlap, if any. */
  onDrop: (startMin: number, hit: Task | undefined, flyTop: number) => void;
}

const LONG_PRESS_MS = 450;
const STILL_MS = 520;

/** Long-press a timeline row to drag it; gaps expand into 30-minute slots meanwhile. Returns a cleanup. */
export function attachLongPress(row: HTMLElement, opts: LongPressOpts): () => void {
  let lp: { x: number; y: number; timer: ReturnType<typeof setTimeout> } | null = null;
  let m: {
    tl: HTMLElement;
    fly: HTMLElement;
    grab: number;
    t0: number;
    r0: number;
    s: number;
    hit: Task | undefined;
  } | null = null;
  let last = 0;
  let raf = 0;

  const place = () => {
    if (!m) return;
    const t = opts.getTask();
    const s = opts.getSettings();
    const A = measure(m.tl);
    const T = m.tl.getBoundingClientRect().top;
    const [a, z] = [s.dayStartHour * 60, s.dayEndHour * 60];
    m.s = Math.max(a, Math.min(z - t.lengthMin, Math.round(yToMin(A, last - m.grab - T) / s.snap) * s.snap));
    m.fly.style.top = `${minToYAnchored(A, m.s)}px`;
    const [time, suffix] = clockParts(m.s);
    const tm = m.fly.querySelector('.tm')!;
    tm.textContent = time;
    if (suffix) {
      const small = document.createElement('small');
      small.className = 'ampm';
      small.textContent = suffix;
      tm.append(small);
    }
    m.fly.querySelector('small')!.textContent =
      `${clock(m.s)}–${clock(m.s + t.lengthMin)} · ${formatDuration(t.lengthMin)}`;
    m.hit = findOverlap(opts.getTasks(), { id: t.id, startMin: m.s, lengthMin: t.lengthMin });
    m.fly.classList.toggle('bad', !!m.hit);
  };

  const loop = () => {
    if (!m) return;
    if (performance.now() - m.t0 < STILL_MS) {
      // Keep the pressed row still while the gaps open above it.
      scrollBy(0, row.getBoundingClientRect().top - m.r0);
    } else if (last < 90) scrollBy(0, -9);
    else if (last > innerHeight - 140) scrollBy(0, 9);
    place();
    raf = requestAnimationFrame(loop);
  };

  const cancelPress = () => {
    if (!lp) return;
    clearTimeout(lp.timer);
    row.classList.remove('press');
    lp = null;
  };

  const start = () => {
    if (!lp) return;
    row.classList.remove('press');
    const tl = row.closest<HTMLElement>('.tl')!;
    const rr = row.getBoundingClientRect();
    const fly = row.cloneNode(true) as HTMLElement;
    fly.classList.add('fly');
    fly.classList.remove('live', 'press', 'orig');
    fly.removeAttribute('data-s');
    fly.style.height = `${rr.height}px`;
    fly.style.top = `${row.offsetTop}px`;
    tl.appendChild(fly);
    m = {
      tl,
      fly,
      grab: lp.y - rr.top,
      t0: performance.now(),
      r0: rr.top,
      s: opts.getTask().startMin ?? 0,
      hit: undefined,
    };
    last = lp.y;
    lp = null;
    navigator.vibrate?.(12);
    opts.onStart();
    raf = requestAnimationFrame(loop);
  };

  const down = (e: PointerEvent) => {
    if (e.button > 0 || (e.target as HTMLElement).closest('.ck')) return;
    lp = { x: e.clientX, y: e.clientY, timer: setTimeout(start, LONG_PRESS_MS) };
    row.classList.add('press');
    addEventListener('pointermove', move, { passive: false });
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  };

  const move = (e: PointerEvent) => {
    if (m) {
      last = e.clientY;
      e.preventDefault();
      place();
    } else if (lp && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 8) cancelPress();
  };

  const swallow = (c: Event) => {
    c.stopPropagation();
    c.preventDefault();
  };

  const end = () => {
    cancelPress();
    removeEventListener('pointermove', move);
    removeEventListener('pointerup', end);
    removeEventListener('pointercancel', end);
    if (!m) return;
    cancelAnimationFrame(raf);
    place();
    const { fly, s, hit } = m;
    const flyTop = fly.getBoundingClientRect().top;
    fly.remove();
    m = null;
    row.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => row.removeEventListener('click', swallow, { capture: true }), 60);
    opts.onDrop(s, hit, flyTop);
  };

  const noTouchScroll = (e: TouchEvent) => m && e.preventDefault();
  const noMenu = (e: Event) => e.preventDefault();
  row.addEventListener('pointerdown', down);
  row.addEventListener('contextmenu', noMenu);
  addEventListener('touchmove', noTouchScroll, { passive: false });
  return () => {
    cancelPress();
    cancelAnimationFrame(raf);
    m?.fly.remove();
    row.removeEventListener('pointerdown', down);
    row.removeEventListener('contextmenu', noMenu);
    removeEventListener('touchmove', noTouchScroll);
    removeEventListener('pointermove', move);
    removeEventListener('pointerup', end);
    removeEventListener('pointercancel', end);
  };
}
