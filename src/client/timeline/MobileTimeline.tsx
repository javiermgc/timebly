import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { dayBounds, sortedBoxes } from '../../shared/schedule.ts';
import { formatDuration, hm } from '../../shared/time.ts';
import type { Task } from '../../shared/types.ts';
import { Check, IconPlus } from '../components/icons.tsx';
import { app } from '../lib/app.ts';
import { useClock } from '../lib/clock.ts';
import { selectLive, selectTops, useDayTasks, useSettings } from '../lib/hooks.ts';
import { useUi } from '../lib/ui-store.ts';
import { FUSION_RADIUS, fusion, interpolateY, markerColor, nearestRow, timelineEntries } from './now-marker.ts';

/** px per minute: 15 min = 72 px, room for the time line and a two-line title. */
export const MPX = 4.8;

/** Hidden 30-minute slots inside a gap, revealed while dragging (Task 14). */
function Slots({ a, z }: { a: number; z: number }) {
  const out = [];
  for (let m = Math.ceil((a + 15) / 30) * 30; m <= z - 15; m += 30) {
    out.push(
      <span key={m} className="sl2" data-m={m}>
        <span className="t2">{hm(m)}</span>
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
  st.setProperty('--ac', markerColor(tasks.find((t) => t.id === best.id), 'mobile', nowMin));
  st.setProperty('--ce', fusion(best.distance, FUSION_RADIUS).toFixed(3));
  st.setProperty('--cy', `${a}px`);
  st.setProperty('--chh', `${z - a}px`);
}

export function MobileTimeline({ date, expanded = false }: { date: string; expanded?: boolean }) {
  const tasks = useDayTasks(date);
  const settings = useSettings();
  const { today, nowMin } = useClock();
  const compact = useUi((s) => s.timelineView) === 'compact';
  const openSheet = useUi((s) => s.openSheet);
  const ref = useRef<HTMLDivElement>(null);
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

  const off = nowMin < a || nowMin >= z;
  return (
    <div ref={ref} className={`tl${isToday ? ' tlnow' : ''}${expanded ? ' exp' : ''}${isToday && off ? ' noff' : ''}`}>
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
              <span className="tm">{hm(e.startMin)}</span>
              <span className="rail" />
              <span className="gl">
                Libre · {hm(e.startMin)}–{hm(e.endMin)}
              </span>
              <span className="plus" aria-hidden="true">
                <IconPlus />
              </span>
              <Slots a={e.startMin} z={e.endMin} />
            </button>
          );
        }
        const t = e.task;
        const s = t.startMin!;
        const on = t.id === live?.id;
        const ti = tops.findIndex((x) => x.id === t.id);
        return (
          <div
            key={t.id}
            className={`row${t.done ? ' dn' : ''}${on ? ' live' : ''}`}
            data-s={s}
            data-e={s + t.lengthMin}
            data-id={t.id}
            style={{ '--c': `var(--${t.color})`, minHeight: `${(compact ? 15 : t.lengthMin) * MPX}px` } as CSSProperties}
          >
            <span className="tm">{hm(s)}</span>
            <span className="rail">
              <i />
            </span>
            <div className="bd">
              <small>
                {hm(s)}–{hm(s + t.lengthMin)} · {formatDuration(t.lengthMin)}
                {ti >= 0 && (
                  <>
                    {' · '}
                    <span className="ist">★ Top {ti + 1}</span>
                  </>
                )}
                {t.carried && ' · ↻ De ayer'}
                <em className="ah">{on ? ' · Ahora' : ''}</em>
              </small>
              <b className="et" onClick={() => openSheet({ kind: 'edit', id: t.id })}>
                {t.title}
              </b>
            </div>
            <button type="button" className="ck" aria-label="Marcar hecha" aria-pressed={t.done} onClick={() => app.toggleDone(t.id)}>
              <Check />
            </button>
          </div>
        );
      })}
      {isToday && (
        <>
          <div className="mgoo">
            <b className="cp" />
            <b className="gt" />
            <b className="ga" />
          </div>
          <span className="ntag">{hm(nowMin)}</span>
        </>
      )}
    </div>
  );
}
