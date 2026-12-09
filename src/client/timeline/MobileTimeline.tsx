import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { carriedDays } from '../../shared/review.ts';
import { dayBounds, sortedBoxes } from '../../shared/schedule.ts';
import { formatDuration, clock, clockParts } from '../../shared/time.ts';
import { GutterTime } from '../components/GutterTime.tsx';
import type { Settings, Task } from '../../shared/types.ts';
import { Check, IconPlus } from '../components/icons.tsx';
import { onActivateKey } from '../lib/a11y.ts';
import { app } from '../lib/app.ts';
import { useClock } from '../lib/clock.ts';
import { selectLive, selectTops, useDayTasks, useSettings } from '../lib/hooks.ts';
import { S } from '../lib/strings.ts';
import { showToast } from '../lib/toast.ts';
import { useUi } from '../lib/ui-store.ts';
import { attachLongPress } from './mobile-drag.ts';
import {
  FUSION_RADIUS,
  fusion,
  interpolateY,
  markerColor,
  nearestRow,
  timelineEntries,
} from './now-marker.ts';

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** px per minute: 15 min = 72 px, room for the time line and a two-line title. */
export const MPX = 4.8;

/** Hidden 30-minute slots inside a gap, revealed while dragging (Task 14). */
function Slots({ a, z }: { a: number; z: number }) {
  const out = [];
  for (let m = Math.ceil((a + 15) / 30) * 30; m <= z - 15; m += 30) {
    out.push(
      <span key={m} className="sl2" data-m={m}>
        <span className="t2">
          <GutterTime min={m} />
        </span>
        <span className="rail" />
      </span>,
    );
  }
  return (
    <span className="slots">
      <span className="si">{out}</span>
    </span>
  );
}

/** Places the liquid now-marker from the rendered rows, like the mockup's mobNow(). */
function placeNow(tl: HTMLElement, tasks: readonly Task[], nowMin: number) {
  const els = [...tl.querySelectorAll<HTMLElement>('[data-s]')];
  const anchors: [number, number][] = els.map((el) => {
    const tm = el.querySelector<HTMLElement>('.tm')!;
    return [Number(el.dataset.s), tm.offsetTop + parseFloat(getComputedStyle(tm).paddingTop) + 9];
  });
  const last = els.at(-1);
  if (last) anchors.push([Number(last.dataset.e), last.offsetTop + last.offsetHeight]);
  const y = interpolateY(anchors, nowMin);
  const rows = [...tl.querySelectorAll<HTMLElement>('.row')].map((r) => ({
    id: r.dataset.id!,
    top: r.offsetTop + 3,
    bottom: r.offsetTop + r.offsetHeight - 3,
  }));
  const near = selectLive([...tasks], nowMin);
  const st = tl.style;
  st.setProperty('--ny', `${y}px`);
  st.setProperty('--hc', markerColor(near, 'mobile', nowMin));
  st.setProperty('--tc', near ? (near.done ? 'var(--ink)' : '#15161a') : 'var(--bg)');
  const best = nearestRow(rows, y);
  if (!best) return st.setProperty('--ce', '0');
  const { top: a, bottom: z } = best.row;
  const ah = Math.min(26, z - a - 2);
  st.setProperty('--ay', `${Math.max(a + ah / 2, Math.min(z - ah / 2, y))}px`);
  st.setProperty('--ah', `${ah}px`);
  st.setProperty(
    '--ac',
    markerColor(
      tasks.find((t) => t.id === best.id),
      'mobile',
      nowMin,
    ),
  );
  st.setProperty('--ce', fusion(best.distance, FUSION_RADIUS).toFixed(3));
  st.setProperty('--cy', `${a}px`);
  st.setProperty('--chh', `${z - a}px`);
}

type DragPhase = 'drag' | 'hold' | 'collapse';
interface DragState {
  id: string;
  phase: DragPhase;
  /** Where the row should land on screen (top in px) once re-rendered at `startMin`. */
  flyTop?: number;
  startMin?: number;
}

interface RowCtx {
  tasks: readonly Task[];
  settings: Settings;
  onStart: (id: string) => void;
  onDrop: (t: Task, startMin: number, hit: Task | undefined, flyTop: number) => void;
}

function TimelineRow({
  task: t,
  compact,
  live,
  topIndex,
  orig,
  ctx,
}: {
  task: Task;
  compact: boolean;
  live: boolean;
  topIndex: number;
  orig: boolean;
  ctx: RowCtx;
}) {
  const openSheet = useUi((s) => s.openSheet);
  const ref = useRef<HTMLDivElement>(null);
  const latest = useRef({ t, ctx });
  useLayoutEffect(() => {
    latest.current = { t, ctx };
  });
  useEffect(
    () =>
      attachLongPress(ref.current!, {
        getTask: () => latest.current.t,
        getTasks: () => latest.current.ctx.tasks,
        getSettings: () => latest.current.ctx.settings,
        onStart: () => latest.current.ctx.onStart(latest.current.t.id),
        onDrop: (s, hit, flyTop) => latest.current.ctx.onDrop(latest.current.t, s, hit, flyTop),
      }),
    [],
  );
  const s = t.startMin!;
  return (
    <div
      ref={ref}
      className={`row${t.done ? ' dn' : ''}${live ? ' live' : ''}${orig ? ' orig' : ''}`}
      data-s={s}
      data-e={s + t.lengthMin}
      data-id={t.id}
      style={
        { '--c': `var(--${t.color})`, minHeight: `${(compact ? 15 : t.lengthMin) * MPX}px` } as CSSProperties
      }
    >
      <span className="tm">
        <GutterTime min={s} />
      </span>
      <span className="rail">
        <i />
      </span>
      <div className="bd">
        <small>
          {clock(s)}–{clock(s + t.lengthMin)} · {formatDuration(t.lengthMin)}
          {topIndex >= 0 && (
            <>
              {' · '}
              <span className="ist">★ Top {topIndex + 1}</span>
            </>
          )}
          <em className="ah">{live ? ' · Ahora' : ''}</em>
        </small>
        <b
          className="et"
          role="button"
          tabIndex={0}
          onClick={() => openSheet({ kind: 'edit', id: t.id })}
          onKeyDown={onActivateKey(() => openSheet({ kind: 'edit', id: t.id }))}
        >
          {t.title}
        </b>
        {t.carried && <span className="cy">↻ {capitalize(S.carried(carriedDays(t) ?? 1))}</span>}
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
    </div>
  );
}

const COLLAPSE_MS = 560;

export function MobileTimeline({ date, expanded = false }: { date: string; expanded?: boolean }) {
  const tasks = useDayTasks(date);
  const settings = useSettings();
  const { today, nowMin } = useClock();
  const compact = useUi((s) => s.timelineView) === 'compact';
  const openSheet = useUi((s) => s.openSheet);
  const ref = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const isToday = date === today;
  const [a, z] = dayBounds(settings);
  const boxes = sortedBoxes(tasks);
  const tops = selectTops(tasks);
  const live = isToday ? selectLive(tasks, nowMin) : undefined;
  const entries = timelineEntries(boxes, a, z);

  useLayoutEffect(() => {
    const tl = ref.current;
    if (!tl || !isToday) return;
    const run = () => placeNow(tl, tasks, nowMin);
    run();
    const ro = new ResizeObserver(run);
    ro.observe(tl);
    return () => ro.disconnect();
  }, [isToday, tasks, nowMin, compact]);

  const ctx: RowCtx = {
    tasks,
    settings,
    onStart: (id) => setDrag({ id, phase: 'drag' }),
    onDrop: (t, startMin, hit, flyTop) => {
      if (hit) {
        showToast(S.overlapRevertTask(hit.title));
        setDrag({ id: t.id, phase: 'hold' });
      } else if (startMin !== t.startMin) {
        setDrag({ id: t.id, phase: 'hold', flyTop, startMin });
        void app.update(t.id, { startMin }, { undoLabel: S.moved(t.title, startMin, t.lengthMin) });
      } else setDrag({ id: t.id, phase: 'hold', flyTop, startMin });
    },
  };

  // After a drop: once the row is rendered at its new time (gaps still open), put it where it was dropped,
  // then collapse the gaps while keeping it still on screen.
  useLayoutEffect(() => {
    if (drag?.phase !== 'hold') return;
    const row = ref.current?.querySelector<HTMLElement>(`.row[data-id="${drag.id}"]`);
    if (!row) return setDrag(null);
    if (drag.startMin != null && Number(row.dataset.s) !== drag.startMin) return; // replica not caught up yet
    if (drag.flyTop != null) scrollBy(0, row.getBoundingClientRect().top - drag.flyTop);
    const r0 = row.getBoundingClientRect().top;
    const t0 = performance.now();
    // The collapse loop outlives this effect (the phase change re-runs it), so only the first frame is cancellable.
    const first = requestAnimationFrame(() => {
      setDrag({ id: drag.id, phase: 'collapse' });
      const keep = () => {
        if (row.isConnected) scrollBy(0, row.getBoundingClientRect().top - r0);
        if (row.isConnected && performance.now() - t0 < COLLAPSE_MS) requestAnimationFrame(keep);
        else setDrag(null);
      };
      keep();
    });
    return () => cancelAnimationFrame(first);
  }, [drag, tasks]);

  const off = nowMin < a || nowMin >= z;
  return (
    <div
      ref={ref}
      className={`tl${isToday ? ' tlnow' : ''}${expanded || drag?.phase === 'drag' || drag?.phase === 'hold' ? ' exp' : ''}${
        drag && drag.phase !== 'drag' ? ' settle' : ''
      }${isToday && off ? ' noff' : ''}`}
    >
      {entries.map((e) => {
        if (e.kind === 'gap') {
          return (
            <button
              key={`g${e.startMin}`}
              type="button"
              className="gap"
              data-m={e.startMin}
              data-s={e.startMin}
              data-e={e.endMin}
              onClick={() => openSheet({ kind: 'slot', startMin: e.startMin })}
            >
              <span className="tm">
                <GutterTime min={e.startMin} />
              </span>
              <span className="rail" />
              <span className="gl">
                Libre · {clock(e.startMin)}–{clock(e.endMin)}
              </span>
              <span className="plus" aria-hidden="true">
                <IconPlus />
              </span>
              <Slots a={e.startMin} z={e.endMin} />
            </button>
          );
        }
        const t = e.task;
        return (
          <TimelineRow
            key={t.id}
            task={t}
            compact={compact}
            live={t.id === live?.id}
            topIndex={tops.findIndex((x) => x.id === t.id)}
            orig={drag?.id === t.id && drag.phase === 'drag'}
            ctx={ctx}
          />
        );
      })}
      {isToday && (
        <>
          <div className="mgoo">
            <b className="cp" />
            <b className="gt" />
            <b className="ga" />
          </div>
          <span className="ntag">{clockParts(nowMin)[0]}</span>
        </>
      )}
    </div>
  );
}
