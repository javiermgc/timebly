import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { dayLabel, daysBetween, stripRange, toDate, weekday } from '../../shared/time.ts';
import { useDays } from '../lib/hooks.ts';
import { IconChevronLeft, IconChevronRight } from './icons.tsx';

const DL = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];

interface Props {
  selected: string;
  today: string;
  onSelect: (date: string) => void;
}

type Side = 'left' | 'right' | null;

const prefersReducedMotion = () =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Horizontally scrolling day pills (previous month → next month), with mouse drag and wheel. */
export function WeekStrip({ selected, today, onSelect }: Props) {
  const { from, to } = stripRange(selected);
  const days = useDays(from, to);
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; sl: number; moved: boolean } | null>(null);
  const suppress = useRef(false);
  const animateNext = useRef(false);
  const [todaySide, setTodaySide] = useState<Side>(null);
  const month = selected.slice(0, 7);

  /** Which edge today lies beyond, or null when its pill is on screen (its center is in the viewport). */
  const updateTodaySide = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    if (today < from) return setTodaySide('left');
    if (today > to) return setTodaySide('right');
    const pill = el.querySelector<HTMLElement>('.pill.tdy');
    if (!pill) return setTodaySide(null);
    const center = pill.offsetLeft + pill.offsetWidth / 2;
    if (center < el.scrollLeft) setTodaySide('left');
    else if (center > el.scrollLeft + el.clientWidth) setTodaySide('right');
    else setTodaySide(null);
  }, [today, from, to]);

  /** Scrolls the strip so `pill` is centered, smoothly when asked to. */
  const center = (el: HTMLElement, pill: HTMLElement, smooth: boolean) => {
    const left = pill.offsetLeft - el.clientWidth / 2 + pill.offsetWidth / 2;
    if (smooth && typeof el.scrollTo === 'function') el.scrollTo({ left, behavior: 'smooth' });
    else el.scrollLeft = left;
  };

  // Center the selected pill on mount, when the month changes, or when it is out of view.
  useLayoutEffect(() => {
    const el = ref.current;
    const pill = el?.querySelector<HTMLElement>('.pill.on');
    const animate = animateNext.current;
    animateNext.current = false;
    if (!el || !pill) return;
    const outOfView =
      pill.offsetLeft < el.scrollLeft || pill.offsetLeft + pill.offsetWidth > el.scrollLeft + el.clientWidth;
    const sameMonth = el.dataset.month === month;
    if (outOfView || !sameMonth) {
      const left = pill.offsetLeft - el.clientWidth / 2 + pill.offsetWidth / 2;
      if (animate && sameMonth && typeof el.scrollTo === 'function')
        el.scrollTo({ left, behavior: 'smooth' });
      else el.scrollLeft = left;
      el.dataset.month = month;
    }
    updateTodaySide();
  }, [selected, month, updateTodaySide]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.addEventListener('scroll', updateTodaySide, { passive: true });
    window.addEventListener('resize', updateTodaySide);
    return () => {
      el.removeEventListener('scroll', updateTodaySide);
      window.removeEventListener('resize', updateTodaySide);
    };
  }, [updateTodaySide]);

  const backToToday = () => {
    const smooth = !prefersReducedMotion();
    const el = ref.current;
    const pill = el?.querySelector<HTMLElement>('.pill.tdy');
    // Today may already be selected (only scrolled away), so scroll here rather than rely on the effect.
    if (el && pill) center(el, pill, smooth);
    animateNext.current = smooth;
    onSelect(today);
  };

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
    <div className="weekbox" data-today={todaySide ?? undefined}>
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
      {todaySide && (
        <button
          type="button"
          className={`tback ${todaySide}`}
          aria-label={`Volver a hoy, ${dayLabel(today)}`}
          onClick={backToToday}
        >
          {todaySide === 'left' && <IconChevronLeft />}
          Hoy
          {todaySide === 'right' && <IconChevronRight />}
        </button>
      )}
    </div>
  );
}
