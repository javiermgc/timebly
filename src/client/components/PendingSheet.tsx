import { clock, relativeLabel } from '../../shared/time.ts';
import { app } from '../lib/app.ts';
import { useClock } from '../lib/clock.ts';
import { usePending } from '../lib/hooks.ts';
import { useUi } from '../lib/ui-store.ts';
import { Check, IconClose, IconToday } from './icons.tsx';
import { pendingTitle } from '../lib/pending.ts';
import { Sheet } from './Sheet.tsx';

export function PendingSheet() {
  const today = useClock((s) => s.today);
  const { days, tasks } = usePending(today);
  const close = useUi((s) => s.closeSheet);
  return (
    <Sheet label="Review pendiente" onClose={close}>
      {tasks.length ? (
        <>
          <h4>{pendingTitle(days, today, (d) => (d === 'ayer' ? 'Review de ayer' : `Review d${d}`))}</h4>
          <p className="mut">
            Marca lo que hiciste. Lo demás pasa al brain dump de hoy, sin hora, para no descuadrar tus cajas.
          </p>
          <ul className="ql">
            {tasks.map((t) => (
              <li key={t.id} className="qr" style={{ '--c': `var(--${t.color})` } as React.CSSProperties}>
                <i className="dot" />
                <span className="qt">
                  <b>{t.title}</b>
                  <small>
                    {relativeLabel(t.date, today)} ·{' '}
                    {t.startMin != null
                      ? `${clock(t.startMin)}–${clock(t.startMin + t.lengthMin)}`
                      : 'sin caja'}
                  </small>
                </span>
                <button
                  type="button"
                  className="ck"
                  aria-label="Marcar hecha"
                  onClick={() => app.pendingDone(t.id)}
                >
                  <Check />
                </button>
                <span className="qb">
                  <button type="button" className="ch" onClick={() => app.pendingToToday(t.id, today)}>
                    <IconToday />
                    Hoy
                  </button>
                  <button type="button" className="x" aria-label="Descartar" onClick={() => app.drop(t.id)}>
                    <IconClose />
                  </button>
                </span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="cta"
            onClick={() =>
              app.pendingAllToToday(
                tasks.map((t) => t.id),
                today,
              )
            }
          >
            Pasar {tasks.length === 1 ? 'la que queda' : `las ${tasks.length}`} a hoy
          </button>
          <button type="button" className="ghost" onClick={close}>
            Más tarde
          </button>
        </>
      ) : (
        <>
          <h4>Todo al día</h4>
          <p className="okmsg">Ayer queda al día. Lo que pasó a hoy está en tu brain dump, sin hora.</p>
          <button type="button" className="ghost" onClick={close}>
            Cerrar
          </button>
        </>
      )}
    </Sheet>
  );
}
