import { useId } from 'react';
import { selectTops, useDayTasks } from '../lib/hooks.ts';
import { S } from '../lib/strings.ts';
import { useUi } from '../lib/ui-store.ts';
import { IconChevronDown } from './icons.tsx';
import { TopThree } from './TopThree.tsx';

/** Mobile "Hoy" Top 3: the header toggles between the full list and a one-line summary. */
export function CollapsibleTopThree({ date, isToday }: { date: string; isToday: boolean }) {
  const tops = selectTops(useDayTasks(date));
  const collapsed = useUi((s) => s.topCollapsed);
  const setCollapsed = useUi((s) => s.setTopCollapsed);
  const listId = useId();
  const done = tops.filter((t) => t.done).length;
  const next = tops.find((t) => !t.done);

  if (collapsed) {
    const title = tops.length ? S.top.summary(done, tops.length) : S.top.empty;
    const sub = !tops.length ? S.top.emptyHint : next ? S.top.next(next.title, next.startMin) : S.top.allDone;
    return (
      <section className="t3">
        <h3>
          <button
            type="button"
            className="t3s"
            aria-expanded={false}
            aria-controls={listId}
            onClick={() => setCollapsed(false)}
          >
            <span className="t3d" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <i key={i} className={tops[i]?.done ? 'on' : tops[i] ? '' : 'off'} />
              ))}
            </span>
            <span className="t3t">
              <b>{title}</b>
              <span>{sub}</span>
            </span>
            <IconChevronDown className="t3i" />
          </button>
        </h3>
        <div id={listId} hidden />
      </section>
    );
  }

  return (
    <section className="t3">
      <h3>
        <button
          type="button"
          className="t3h"
          aria-expanded
          aria-controls={listId}
          onClick={() => setCollapsed(true)}
        >
          <span>
            Top 3 {isToday ? 'de hoy' : 'del día'} <span>Lo que sí o sí</span>
          </span>
          <span className="t3c">
            {tops.length > 0 && `${done}/${tops.length}`}
            <IconChevronDown className="t3i up" />
          </span>
        </button>
      </h3>
      <div id={listId}>
        <TopThree date={date} checkable />
      </div>
    </section>
  );
}
