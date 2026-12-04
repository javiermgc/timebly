import { useClock } from '../lib/clock.ts';
import { usePending } from '../lib/hooks.ts';
import { cap, pendingTitle } from '../lib/pending.ts';
import { useUi } from '../lib/ui-store.ts';
import { IconReview } from './icons.tsx';

/** Today only: earlier days left without review. Nothing moves until the user decides. */
export function PendingBanner() {
  const today = useClock((s) => s.today);
  const { days, tasks } = usePending(today);
  const openSheet = useUi((s) => s.openSheet);
  if (!days.length) return null;
  const n = tasks.length;
  return (
    <button type="button" className="pend" onClick={() => openSheet({ kind: 'pending' })}>
      <span className="pi">
        <IconReview />
      </span>
      <span>
        <b>{pendingTitle(days, today, (d) => `${cap(d)} quedó sin review`)}</b>
        <small>
          {n} {n === 1 ? 'tarea' : 'tareas'} sin cerrar · Revisar ahora (1 min)
        </small>
      </span>
      <span className="chev" aria-hidden="true">
        ›
      </span>
    </button>
  );
}
