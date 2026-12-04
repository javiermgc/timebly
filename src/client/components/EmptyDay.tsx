import { dayLabel } from '../../shared/time.ts';
import { useIsDesktop } from '../lib/layout.ts';
import { useUi } from '../lib/ui-store.ts';

/** Shown instead of the Top 3 when a day has no tasks. */
export function EmptyDay({ date }: { date: string }) {
  const desktop = useIsDesktop();
  const setTab = useUi((s) => s.setTab);
  const focus = useUi((s) => s.requestAddFocus);
  return (
    <div className="empty">
      <svg viewBox="0 0 120 70" aria-hidden="true">
        <rect className="a" x="10" y="6" width="100" height="16" rx="8" />
        <rect x="10" y="29" width="76" height="16" rx="8" />
        <rect x="10" y="52" width="50" height="12" rx="6" />
      </svg>
      <h4>Día en blanco</h4>
      <p>
        No hay nada planificado para el {dayLabel(date).toLowerCase()}. Vacía la cabeza en el brain dump y
        luego da caja a lo importante.
      </p>
      <button
        type="button"
        className="cta"
        onClick={() => {
          if (!desktop) setTab('plan');
          focus();
        }}
      >
        Abrir{' '}
        <span className="ci2">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 7h14M5 12h14M5 17h9" />
          </svg>
          Brain dump
        </span>
      </button>
      <p className="tip">También puedes tocar un hueco libre para crear una caja.</p>
    </div>
  );
}
