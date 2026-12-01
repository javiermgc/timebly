import { useState } from 'react';
import { formatDuration } from '../../shared/time.ts';
import { app } from '../lib/app.ts';
import { useTask } from '../lib/hooks.ts';
import { S } from '../lib/strings.ts';
import { showToast } from '../lib/toast.ts';
import { useUi } from '../lib/ui-store.ts';
import { Sheet } from './Sheet.tsx';
import { TimeChip } from './TimeChip.tsx';

const DURATIONS = [15, 30, 45, 60, 90, 120];

export function EditTaskSheet({ id }: { id: string }) {
  const t = useTask(id);
  const close = useUi((s) => s.closeSheet);
  const openSheet = useUi((s) => s.openSheet);
  const [name, setName] = useState<string | null>(null);
  if (!t) return null;
  const value = name ?? t.title;
  const saveName = () => app.rename(id, value);

  return (
    <Sheet label="Editar tarea" onClose={close}>
      <h4>Editar tarea</h4>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await saveName();
          close();
          showToast(S.saved);
        }}
      >
        <label className="lab" htmlFor={`en-${id}`}>
          Nombre
        </label>
        <input
          className="ci wide"
          id={`en-${id}`}
          value={value}
          maxLength={200}
          autoComplete="off"
          onChange={(e) => setName(e.target.value)}
        />
      </form>
      <div className="lab">Duración</div>
      <div className="chips">
        {DURATIONS.map((v) => (
          <button
            key={v}
            type="button"
            className={`ch${t.lengthMin === v ? ' on' : ''}`}
            onClick={async () => {
              await saveName();
              await app.update(id, { lengthMin: v });
            }}
          >
            {formatDuration(v)}
          </button>
        ))}
      </div>
      <div className="lab lrow">
        Caja
        {t.startMin != null ? <TimeChip task={t} /> : <span className="mut">Sin caja</span>}
      </div>
      <div className="crow">
        <button
          type="button"
          className="ch"
          onClick={async () => {
            await saveName();
            openSheet({ kind: 'box', id });
          }}
        >
          {t.startMin != null ? 'Cambiar hora' : 'Dar caja'}
        </button>
        {t.startMin != null && (
          <button
            type="button"
            className="ch"
            onClick={async () => {
              await saveName();
              await app.update(id, { startMin: null }, { trusted: true });
            }}
          >
            Quitar caja
          </button>
        )}
      </div>
      <div className="erow">
        <button
          type="button"
          className="ch"
          onClick={async () => {
            await saveName();
            close();
            await app.moveToTomorrow(id);
          }}
        >
          Mover a mañana
        </button>
        <button
          type="button"
          className="ch del"
          onClick={async () => {
            close();
            await app.drop(id);
          }}
        >
          Eliminar
        </button>
      </div>
      <button
        type="button"
        className="cta"
        onClick={async () => {
          await saveName();
          close();
          showToast(S.saved);
        }}
      >
        Guardar
      </button>
      <button type="button" className="ghost" onClick={close}>
        Cancelar
      </button>
    </Sheet>
  );
}
