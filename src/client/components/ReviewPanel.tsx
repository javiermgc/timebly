import { addDays, dayLabel } from '../../shared/time.ts';
import type { Task } from '../../shared/types.ts';
import { app } from '../lib/app.ts';
import { useDayTasks } from '../lib/hooks.ts';
import { IconClose } from './icons.tsx';

const Item = ({ t, discard }: { t: Task; discard?: boolean }) => (
  <li style={{ '--c': `var(--${t.color})` } as React.CSSProperties}>
    <i className="dot" />
    <span>{t.title}</span>
    {discard && (
      <button type="button" className="x" aria-label="Descartar" onClick={() => app.drop(t.id)}>
        <IconClose />
      </button>
    )}
  </li>
);

/** End-of-day review: what went to plan, and what moves to the next day's brain dump. */
export function ReviewBody({ date, tasks }: { date: string; tasks: readonly Task[] }) {
  const done = tasks.filter((t) => t.done);
  const left = tasks.filter((t) => !t.done);
  const pct = tasks.length ? Math.round((done.length / tasks.length) * 100) : 0;
  const next = addDays(date, 1);
  return (
    <>
      <div className="meter">
        <p>
          <b>{done.length}</b> de {tasks.length} tareas hechas
        </p>
        <div className="bar">
          <i style={{ width: `${pct}%` }} />
        </div>
      </div>
      <div className="rv">
        <div className="card ok">
          <h4>Fue según el plan</h4>
          <ul>
            {done.length ? (
              done.map((t) => <Item key={t.id} t={t} />)
            ) : (
              <li className="mut">Aún nada. A por la primera.</li>
            )}
          </ul>
        </div>
        <div className="card mv">
          <h4>Pasa a mañana</h4>
          <ul>
            {left.length ? (
              left.map((t) => <Item key={t.id} t={t} discard />)
            ) : (
              <li className="mut">Nada pendiente.</li>
            )}
          </ul>
        </div>
      </div>
      {left.length ? (
        <button type="button" className="cta" onClick={() => app.moveUndoneToNextDay(date)}>
          Pasar {left.length} {left.length === 1 ? 'tarea' : 'tareas'} al {dayLabel(next).toLowerCase()}
        </button>
      ) : (
        <div className="empty ok">
          <svg viewBox="0 0 120 70" aria-hidden="true">
            <rect x="10" y="6" width="100" height="16" rx="8" />
            <rect x="10" y="29" width="76" height="16" rx="8" />
            <rect x="10" y="52" width="50" height="12" rx="6" />
            <path className="c" d="M17 14l3 3 5-6M17 37l3 3 5-6M16 58l2.5 2.5 4-4.5" />
          </svg>
          <h4>Día al día</h4>
          <p>No queda nada pendiente. Todo lo que planificaste está hecho o ya tiene sitio en otro día.</p>
        </div>
      )}
    </>
  );
}

export function ReviewPanel({ date }: { date: string }) {
  return <ReviewBody date={date} tasks={useDayTasks(date)} />;
}
