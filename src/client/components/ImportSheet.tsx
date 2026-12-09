import { useRef, useState } from 'react';
import type { ImportMode, ImportResult } from '../../shared/backup.ts';
import { app, engine } from '../lib/app.ts';
import { importBackup, readBackupFile, type ImportError, type LoadedBackup } from '../lib/backup.ts';
import { S } from '../lib/strings.ts';
import { showNotice } from '../lib/toast.ts';
import { useUi } from '../lib/ui-store.ts';
import { IconClose } from './icons.tsx';
import { Sheet } from './Sheet.tsx';

const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });

const MODES: { mode: ImportMode; label: string; sub: string }[] = [
  {
    mode: 'merge',
    label: 'Fusionar',
    sub: 'Añade lo nuevo y, si una tarea está en los dos sitios, se queda con la versión más reciente.',
  },
  {
    mode: 'skip',
    label: 'Omitir las que ya existen',
    sub: 'Añade solo las tareas nuevas; las que ya tienes no se tocan.',
  },
];

type Step =
  | { kind: 'pick'; error?: ImportError }
  | { kind: 'mode'; backup: LoadedBackup; error?: ImportError; busy?: boolean }
  | { kind: 'done'; result: ImportResult };

/** Restores a full JSON backup: pick the file, choose merge or skip, see what changed. */
export function ImportSheet({ sync = () => engine.syncNow() }: { sync?: () => Promise<void> }) {
  const close = useUi((s) => s.closeSheet);
  const openSheet = useUi((s) => s.openSheet);
  const input = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>({ kind: 'pick' });

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const r = await readBackupFile(file);
    setStep(r.ok ? { kind: 'mode', backup: r.backup } : { kind: 'pick', error: r.error });
  };

  const run = async (backup: LoadedBackup, mode: ImportMode) => {
    setStep({ kind: 'mode', backup, busy: true });
    const r = await importBackup(backup, mode, { sync });
    if (r.ok) for (const n of r.result.notices) showNotice(n, (id) => app.restore(id));
    setStep(r.ok ? { kind: 'done', result: r.result } : { kind: 'mode', backup, error: r.error });
  };

  const back = () => openSheet({ kind: 'settings' });
  const error = step.kind !== 'done' && step.error;

  return (
    <Sheet
      label="Importar datos"
      full
      onClose={close}
      header={
        <div className="shd">
          <h4>Importar datos</h4>
          <button type="button" className="x" aria-label="Cerrar" onClick={close}>
            <IconClose />
          </button>
        </div>
      }
    >
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        className="vh"
        aria-label="Fichero de copia"
        tabIndex={-1}
        onChange={(e) => {
          void onFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {step.kind === 'pick' && (
        <>
          <p className="mut">
            Elige una copia descargada con «Exportar mis datos». Antes de aplicar nada te preguntaremos qué
            hacer con las tareas que ya tienes.
          </p>
          {error && (
            <p className="imerr" role="alert">
              {S.importer.error[error]}
            </p>
          )}
          <button type="button" className="cta" onClick={() => input.current?.click()}>
            Elegir fichero
          </button>
        </>
      )}
      {step.kind === 'mode' && (
        <>
          <p className="okmsg reo">{S.importer.file(step.backup.tasks, longDate(step.backup.exportedAt))}</p>
          {error && (
            <p className="imerr" role="alert">
              {S.importer.error[error]}
            </p>
          )}
          <div className="sgrp" role="group" aria-label="¿Qué hacemos con las tareas que ya tienes?">
            <div className="sgt">¿Qué hacemos con las tareas que ya tienes?</div>
            {MODES.map((m) => (
              <button
                key={m.mode}
                type="button"
                className="srow"
                disabled={step.busy}
                onClick={() => void run(step.backup, m.mode)}
              >
                <span>
                  <b>{m.label}</b>
                  <small>{m.sub}</small>
                </span>
                <span className="chev">›</span>
              </button>
            ))}
          </div>
          <button type="button" className="ghost" disabled={step.busy} onClick={() => input.current?.click()}>
            Elegir otro fichero
          </button>
        </>
      )}
      {step.kind === 'done' && (
        <>
          <p className="okmsg" role="status">
            Importación completada:{' '}
            {S.importer.summary(step.result.added, step.result.updated, step.result.skipped)}
            {step.result.settings === 'updated' ? '. Ajustes actualizados.' : '.'}
          </p>
          <button type="button" className="cta" onClick={close}>
            Listo
          </button>
          <button type="button" className="ghost" onClick={back}>
            Volver a Ajustes
          </button>
        </>
      )}
    </Sheet>
  );
}
