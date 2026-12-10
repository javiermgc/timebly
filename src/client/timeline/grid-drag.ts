import type { Settings } from '../../shared/types.ts';
import { edgeVelocity, posFromRect, SLOT } from './grid-geometry.ts';

interface Opts {
  getSettings: () => Settings;
  getScroller: () => HTMLElement | null;
  onPreview: (startMin: number, lengthMin: number) => void;
  onCommit: (startMin: number, lengthMin: number) => void;
  onCancel: () => void;
}

/**
 * Move (or resize, when the pointer starts on `.rz`) a grid box with the pointer. Starts after 4 px,
 * autoscrolls near the scroller's edges and swallows the click that follows a drag. Returns a cleanup.
 */
export function attachBoxDrag(el: HTMLElement, opts: Opts): () => void {
  let g: {
    y: number;
    cy: number;
    top: number;
    h: number;
    sc0: number;
    rz: boolean;
    moved: boolean;
    pid: number;
    last: [number, number] | null;
  } | null = null;
  let raf = 0;

  const apply = () => {
    if (!g) return;
    const sc = opts.getScroller();
    const s = opts.getSettings();
    const total = (((s.dayEndHour - s.dayStartHour) * 60) / 30) * SLOT;
    const dy = g.cy - g.y + (sc ? sc.scrollTop - g.sc0 : 0);
    let top = g.top;
    let h = g.h;
    if (g.rz) h = Math.max((15 / 30) * SLOT - 4, Math.min(total - top - 2, g.h + dy));
    else top = Math.max(2, Math.min(total - g.h - 2, g.top + dy));
    const pos = posFromRect(top, h, s);
    if (!g.last || g.last[0] !== pos[0] || g.last[1] !== pos[1]) {
      g.last = pos;
      opts.onPreview(...pos);
    }
  };

  const loop = () => {
    raf = 0;
    const sc = opts.getScroller();
    if (!g?.moved || !sc) return;
    const v = edgeVelocity(sc.getBoundingClientRect(), g.cy);
    if (v) {
      const before = sc.scrollTop;
      sc.scrollTop += v;
      if (sc.scrollTop !== before) apply();
    }
    raf = requestAnimationFrame(loop);
  };

  const move = (e: PointerEvent) => {
    if (!g || e.pointerId !== g.pid) return;
    if (!g.moved && Math.abs(e.clientY - g.y) < 4) return;
    if (!g.moved) {
      try {
        el.setPointerCapture(g.pid);
      } catch {
        /* pointer already gone */
      }
      // A data attribute, not a class: React rewrites className whenever the box's own classes change
      // mid-drag (crossing "now", shrinking to 15 min), which would drop the dragged box back under the rest.
      el.dataset.dragging = '';
      g.moved = true;
    }
    g.cy = e.clientY;
    apply();
    if (!raf) raf = requestAnimationFrame(loop);
  };

  const end = (e: PointerEvent) => {
    if (!g || e.pointerId !== g.pid) return;
    const { moved, last } = g;
    g = null;
    cancelAnimationFrame(raf);
    raf = 0;
    removeEventListener('pointermove', move);
    removeEventListener('pointerup', end);
    removeEventListener('pointercancel', end);
    delete el.dataset.dragging;
    if (!moved) return;
    const swallow = (c: Event) => {
      c.stopPropagation();
      c.preventDefault();
    };
    el.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => el.removeEventListener('click', swallow, { capture: true }), 60);
    if (e.type === 'pointercancel' || !last) opts.onCancel();
    else opts.onCommit(...last);
  };

  const down = (e: PointerEvent) => {
    const t = e.target as HTMLElement;
    if (e.button > 0 || t.closest('.ck')) return;
    const sc = opts.getScroller();
    g = {
      y: e.clientY,
      cy: e.clientY,
      top: el.offsetTop,
      h: el.offsetHeight,
      sc0: sc?.scrollTop ?? 0,
      rz: !!t.closest('.rz'),
      moved: false,
      pid: e.pointerId,
      last: null,
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  };

  el.addEventListener('pointerdown', down);
  return () => {
    el.removeEventListener('pointerdown', down);
    removeEventListener('pointermove', move);
    removeEventListener('pointerup', end);
    removeEventListener('pointercancel', end);
    cancelAnimationFrame(raf);
  };
}
