import { findOverlap, freeLength } from '../../shared/schedule.ts';
import { formatDuration, clock } from '../../shared/time.ts';
import { app } from '../lib/app.ts';
import { useDayTasks, useSettings } from '../lib/hooks.ts';
import { S } from '../lib/strings.ts';
import { showToast } from '../lib/toast.ts';
import { useUi } from '../lib/ui-store.ts';
import { Sheet } from './Sheet.tsx';

/** "¿Qué va a las…?": fills a free slot of the selected day with a task from the brain dump. */
export function SlotSheet({ startMin }: { startMin: number }) {
  const date = useUi((s) => s.selected);
  const close = useUi((s) => s.closeSheet);
  const tasks = useDayTasks(date);
  const settings = useSettings();
  const max = freeLength(tasks, startMin, settings);
  const len = Math.min(settings.defaultDuration, max);
  const unboxed = tasks.filter((t) => t.startMin == null && !t.done);
  // Last line of defence: never offer to box a task inside an existing box.
  const busy = findOverlap(tasks, { startMin, lengthMin: 1 });
  if (busy) {
    return (
      <Sheet label="Asignar caja" onClose={close}>
        <h4>Hueco ocupado</h4>
        <p className="mut">{S.slotBusy(busy.title, busy.startMin, busy.lengthMin)}</p>
        <button type="button" className="ghost" onClick={close}>
          Cerrar
        </button>
      </Sheet>
    );
  }
  return (
    <Sheet label="Asignar caja" onClose={close}>
      <h4>¿Qué va a las {clock(startMin)}?</h4>
      <p className="mut">Hueco de hasta {formatDuration(max)}. Elige una tarea del brain dump.</p>
      <div className="pick">
        {unboxed.length ? (
          unboxed.map((t) => (
            <button
              key={t.id}
              type="button"
              className="dr"
              onClick={async () => {
                if (await app.update(t.id, { startMin, lengthMin: len })) {
                  close();
                  showToast(S.boxed(t.title, startMin));
                }
              }}
            >
              <span className="tt">{t.title}</span>
              <span className="chip">{formatDuration(len)}</span>
            </button>
          ))
        ) : (
          <p className="mut">El brain dump está vacío.</p>
        )}
      </div>
      <button type="button" className="ghost" onClick={close}>
        Cancelar
      </button>
    </Sheet>
  );
}
