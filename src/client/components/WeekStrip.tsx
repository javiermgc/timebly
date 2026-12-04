import { useLayoutEffect, useRef } from 'react';
import { dayLabel, daysBetween, stripRange, toDate, weekday } from '../../shared/time.ts';
import { useDays } from '../lib/hooks.ts';

const DL = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];

interface Props {
  selected: string;
  today: string;
  onSelect: (date: string) => void;
}

/** Horizontally scrolling day pills (previous month → next month), with mouse drag and wheel. */
export function WeekStrip({ selected, today, onSelect }: Props) {
  const { from, to } = stripRange(selected);
  const days = useDays(from, to);
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; sl: number; moved: boolean } | null>(null);
  const suppress = useRef(false);
  const month = selected.slice(0, 7);

  // Center the selected pill on mount, when the month changes, or when it is out of view.
  useLayoutEffect(() => {
    const el = ref.current;
    const pill = el?.querySelector<HTMLElement>('.pill.on');
    if (!el || !pill) return;
    const outOfView =
      pill.offsetLeft < el.scrollLeft || pill.offsetLeft + pill.offsetWidth > el.scrollLeft + el.clientWidth;
    if (outOfView || el.dataset.month !== month) {
      el.scrollLeft = pill.offsetLeft - el.clientWidth / 2 + pill.offsetWidth / 2;
      el.dataset.month = month;
    }
  }, [selected, month]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      el.scrollBy({ left: e.deltaY, behavior: 'auto' });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  return (
    <div
      className="week"
      ref={ref}
      onPointerDown={(e) => {
        if (e.pointerType !== 'mouse' || e.button > 0) return;
        drag.current = { x: e.clientX, sl: e.currentTarget.scrollLeft, moved: false };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const dx = e.clientX - d.x;
        if (!d.moved && Math.abs(dx) < 5) return;
        if (!d.moved) {
          d.moved = true;
          e.currentTarget.classList.add('wdrag');
        }
        e.currentTarget.scrollLeft = d.sl - dx;
      }}
      onPointerUp={(e) => {
        if (drag.current?.moved) {
          e.currentTarget.classList.remove('wdrag');
          suppress.current = true;
          setTimeout(() => (suppress.current = false), 60);
        }
        drag.current = null;
      }}
      onPointerLeave={(e) => {
        if (drag.current?.moved) e.currentTarget.classList.remove('wdrag');
        drag.current = null;
      }}
    >
      {daysBetween(from, to).map((d) => {
        const dots = days.get(d)?.dots ?? [];
        const cls = ['pill', d === selected && 'on', d === today && 'tdy', d < today && 'past']
          .filter(Boolean)
          .join(' ');
        return (
          <button
            key={d}
            type="button"
            className={cls}
            aria-label={dayLabel(d)}
            aria-current={d === selected ? 'date' : undefined}
            onClick={() => !suppress.current && onSelect(d)}
          >
            <span>{DL[weekday(d)]}</span>
            <b>{toDate(d).getDate()}</b>
            <i>
              {dots.map((c, i) => (
                <em key={i} style={{ '--c': `var(--${c})` } as React.CSSProperties} />
              ))}
            </i>
          </button>
        );
      })}
    </div>
  );
}
