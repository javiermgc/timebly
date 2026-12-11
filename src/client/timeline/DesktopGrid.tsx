import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { dayBounds, findOverlap, sortedBoxes } from '../../shared/schedule.ts';
import { clock, clockParts } from '../../shared/time.ts';
import { GutterTime } from '../components/GutterTime.tsx';
import type { Settings, Task } from '../../shared/types.ts';
import { Check } from '../components/icons.tsx';
import { app } from '../lib/app.ts';
import { useClock } from '../lib/clock.ts';
import { dnd } from '../lib/dnd.ts';
import { selectLive, selectTops, useDayTasks, useSettings } from '../lib/hooks.ts';
import { S } from '../lib/strings.ts';
import { showToast } from '../lib/toast.ts';
import { useUi } from '../lib/ui-store.ts';
import { attachBoxDrag } from './grid-drag.ts';
import { boxRect, dropPos, edgeVelocity, initialScroll, minToY, SLOT } from './grid-geometry.ts';
import { FUSION_RADIUS, fusion, markerColor } from './now-marker.ts';
import { onActivateKey } from '../lib/a11y.ts';

type Pos = { id: string; startMin: number; lengthMin: number };

interface BoxProps {
  task: Task;
  pos: { startMin: number; lengthMin: number };
  dayStart: number;
  isTop: boolean;
  past: boolean;
  live: boolean;
  settings: Settings;
  scroller: React.RefObject<HTMLDivElement | null>;
  onPreview: (p: Pos | null) => void;
  onCommit: (t: Task, startMin: number, lengthMin: number) => void;
}

function GridBox({
  task: t,
  pos,
  dayStart,
  isTop,
  past,
  live,
  settings,
  scroller,
  onPreview,
  onCommit,
}: BoxProps) {
  const ref = useRef<HTMLDivElement>(null);
  const openSheet = useUi((s) => s.openSheet);
  const latest = useRef({ t, settings, onPreview, onCommit });
  useLayoutEffect(() => {
    latest.current = { t, settings, onPreview, onCommit };
  });
  useEffect(
    () =>
      attachBoxDrag(ref.current!, {
        getSettings: () => latest.current.settings,
        getScroller: () => scroller.current,
        onPreview: (startMin, lengthMin) =>
          latest.current.onPreview({ id: latest.current.t.id, startMin, lengthMin }),
        onCommit: (startMin, lengthMin) => latest.current.onCommit(latest.current.t, startMin, lengthMin),
        onCancel: () => latest.current.onPreview(null),
      }),
    [scroller],
  );
  const r = boxRect(pos, dayStart);
  return (
    <div
      ref={ref}
      className={`gb${pos.lengthMin <= 15 ? ' s' : ''}${t.done ? ' dn' : ''}${past ? ' past' : ''}${live ? ' live' : ''}`}
      data-id={t.id}
      style={{ '--c': `var(--${t.color})`, top: r.top, height: r.height } as CSSProperties}
    >
      <div>
        <b
          className="et"
          role="button"
          tabIndex={0}
          onClick={() => openSheet({ kind: 'edit', id: t.id })}
          onKeyDown={onActivateKey(() => openSheet({ kind: 'edit', id: t.id }))}
        >
          {t.title}
        </b>
        <small>
          {clock(pos.startMin)}–{clock(pos.startMin + pos.lengthMin)}
          {isTop ? ' · ★ Top' : ''}
        </small>
      </div>
      <button
        type="button"
        className="ck"
        aria-label="Marcar hecha"
        aria-pressed={t.done}
        onClick={() => app.toggleDone(t.id)}
      >
        <Check />
      </button>
      <i className="rz" aria-hidden="true" />
    </div>
  );
}

/** Desktop "Cajas de tiempo": 15-minute slots, draggable/resizable boxes, drops from the brain dump. */
export function DesktopGrid({ date }: { date: string }) {
  const tasks = useDayTasks(date);
  const settings = useSettings();
  const { today, nowMin } = useClock();
  const openSheet = useUi((s) => s.openSheet);
  const scroller = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState<Pos | null>(null);
  const [ghost, setGhost] = useState<[number, number] | null>(null);
  const [a, z] = dayBounds(settings);
  const isToday = date === today;
  const tops = selectTops(tasks);

  // Boxes as displayed (the one being dragged at its preview position).
  const boxes = sortedBoxes(tasks).map((t) =>
    preview?.id === t.id
      ? { t, startMin: preview.startMin, lengthMin: preview.lengthMin }
      : { t, startMin: t.startMin, lengthMin: t.lengthMin },
  );
  const shown = boxes.map((b) => ({ ...b.t, startMin: b.startMin, lengthMin: b.lengthMin }));
  const live = isToday ? selectLive(shown, nowMin) : undefined;
  // The box being dragged keeps the look it had when picked up (live, past…) and the now marker does not
  // fuse with it: otherwise crossing "now" mid-drag dims it and glues it to the marker, so it reads as
  // sitting under the other boxes.
  const held = preview?.id;
  const heldLive = held && isToday ? selectLive(tasks, nowMin) : undefined;

  // Drop the preview once the replica caught up with it (state adjusted during render, not in an effect).
  const caught = preview && tasks.find((x) => x.id === preview.id);
  if (
    preview &&
    (!caught || (caught.startMin === preview.startMin && caught.lengthMin === preview.lengthMin))
  ) {
    setPreview(null);
  }

  // Initial scroll per day, once its tasks are known.
  const scrolled = useRef<string | null>(null);
  useEffect(() => {
    if (!scroller.current || scrolled.current === date) return;
    if (!tasks.length && scrolled.current !== null) return;
    scrolled.current = date;
    scroller.current.scrollTop = initialScroll(tasks, isToday ? nowMin : null, settings);
  }, [date, tasks, isToday, nowMin, settings]);

  const commit = async (t: Task, startMin: number, lengthMin: number) => {
    if (startMin === t.startMin && lengthMin === t.lengthMin) return setPreview(null);
    const hit = findOverlap(tasks, { id: t.id, startMin, lengthMin });
    if (hit) {
      setPreview(null);
      return showToast(S.overlapRevert(hit.title));
    }
    const ok = await app.update(
      t.id,
      { startMin, lengthMin },
      { undoLabel: S.moved(t.title, startMin, lengthMin) },
    );
    if (!ok) setPreview(null);
  };

  const ghostAt = (clientY: number): [number, number] | null => {
    const t = tasks.find((x) => x.id === dnd.taskId);
    if (!t || !grid.current) return null;
    return dropPos(clientY - grid.current.getBoundingClientRect().top, t.lengthMin, settings);
  };

  // Now marker (today only), as in the mockup's updateNow().
  const vars: Record<string, string> = {};
  let fuse: { id: string; ce: number } | null = null;
  if (isToday) {
    const y = minToY(nowMin, a);
    vars['--ny'] = `${y}px`;
    vars['--hc'] = markerColor(live, 'desktop', nowMin, today);
    vars['--tc'] = live ? (live.done ? 'var(--ink)' : '#15161a') : 'var(--bg)';
    let best: { t: Task; top: number; bottom: number; d: number } | null = null;
    for (const t of shown) {
      if (t.id === held) continue;
      const top = minToY(t.startMin, a) + 2;
      const bottom = top + (t.lengthMin / 30) * SLOT - 4;
      const d = y < top ? top - y : y > bottom ? y - bottom : 0;
      if (!best || d < best.d) best = { t, top, bottom, d };
    }
    if (best) {
      const ah = Math.min(26, best.bottom - best.top - 2);
      const ce = fusion(best.d, FUSION_RADIUS);
      vars['--ay'] = `${Math.max(best.top + ah / 2, Math.min(best.bottom - ah / 2, y))}px`;
      vars['--ah'] = `${ah}px`;
      vars['--ac'] = markerColor(best.t, 'desktop', nowMin, today);
      vars['--ce'] = ce.toFixed(3);
      fuse = { id: best.t.id, ce };
    }
  }
  const off = isToday && (nowMin < a || nowMin >= z);

  const slots = [];
  for (let i = 0; i < (z - a) / 15; i++) {
    const m = a + i * 15;
    const cls = `sl${i % 4 === 2 ? ' h' : i % 2 ? ' q' : ''}`;
    const label =
      i % 4 ? null : (
        <span>
          <GutterTime min={m} />
        </span>
      );
    // A slot under a box (any part of it, the time gutter included) only draws the grid line: no "+ caja".
    slots.push(
      findOverlap(tasks, { startMin: m, lengthMin: 15 }) ? (
        <div key={m} className={`${cls} occ`} style={{ top: (i * SLOT) / 2 }} aria-hidden="true">
          {label}
        </div>
      ) : (
        <button
          key={m}
          type="button"
          className={cls}
          style={{ top: (i * SLOT) / 2 }}
          aria-label={`Hueco ${clock(m)}`}
          onClick={() => openSheet({ kind: 'slot', startMin: m })}
        >
          {label}
        </button>
      ),
    );
  }

  return (
    <div className="gsc" ref={scroller}>
      <div
        ref={grid}
        className={`tg${isToday ? '' : ' nt'}${off ? ' noff' : ''}`}
        style={{ height: ((z - a) / 30) * SLOT, ...vars }}
        onDragOver={(e) => {
          if (!dnd.taskId) return;
          e.preventDefault();
          const sc = scroller.current;
          if (sc) {
            const v = edgeVelocity(sc.getBoundingClientRect(), e.clientY);
            if (v) sc.scrollTop += v * 2;
          }
          const g = ghostAt(e.clientY);
          if (g && (g[0] !== ghost?.[0] || g[1] !== ghost?.[1])) setGhost(g);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setGhost(null);
        }}
        onDrop={async (e) => {
          const t = tasks.find((x) => x.id === dnd.taskId);
          const g = ghostAt(e.clientY);
          setGhost(null);
          dnd.taskId = null;
          if (!t || !g) return;
          e.preventDefault();
          await app.update(t.id, { startMin: g[0], lengthMin: g[1] }, { undoLabel: S.boxed(t.title, g[0]) });
        }}
      >
        {slots}
        {boxes.map(({ t, startMin, lengthMin }) => (
          <GridBox
            key={t.id}
            task={t}
            pos={{ startMin: startMin, lengthMin }}
            dayStart={a}
            isTop={tops.some((x) => x.id === t.id)}
            past={
              t.done ||
              date < today ||
              (isToday && (t.id === held ? t.startMin + t.lengthMin : startMin + lengthMin) <= nowMin)
            }
            live={t.id === (t.id === held ? heldLive : live)?.id}
            settings={settings}
            scroller={scroller}
            onPreview={setPreview}
            onCommit={commit}
          />
        ))}
        <div className="goo">
          {shown.map((t) => {
            const r = boxRect({ startMin: t.startMin, lengthMin: t.lengthMin }, a);
            return (
              <i
                key={t.id}
                style={
                  {
                    '--c': markerColor(t, 'desktop', nowMin, today),
                    top: r.top + 1,
                    height: r.height - 2,
                    opacity: fuse?.id === t.id ? fuse.ce.toFixed(3) : 0,
                  } as CSSProperties
                }
              />
            );
          })}
          <b className="gt" />
          <b className="ga" />
        </div>
        <b className="nl" />
        <span className="ntag">{clockParts(nowMin)[0]}</span>
        {ghost && (
          <div
            className="dghost"
            style={{ top: minToY(ghost[0], a) + 2, height: (ghost[1] / 30) * SLOT - 4 }}
          >
            {clock(ghost[0])}–{clock(ghost[0] + ghost[1])}
          </div>
        )}
      </div>
    </div>
  );
}
