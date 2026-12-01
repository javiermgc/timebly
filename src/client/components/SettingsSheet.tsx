import { formatDuration } from '../../shared/time.ts';
import { PALETTE, type Settings } from '../../shared/types.ts';
import { app } from '../lib/app.ts';
import { useSettings } from '../lib/hooks.ts';
import { useUi } from '../lib/ui-store.ts';
import { IconClose } from './icons.tsx';
import { Sheet } from './Sheet.tsx';

const MIN_SPAN = 6;
const p2 = (n: number) => String(n).padStart(2, '0');
const VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';

function Stepper({ label, value, onStep }: { label: string; value: number; onStep: (d: 1 | -1) => void }) {
  return (
    <div className="srow">
      <span>
        <b>{label}</b>
      </span>
      <span className="stp">
        <button type="button" aria-label={`${label}: menos`} onClick={() => onStep(-1)}>
          −
        </button>
        <output>{p2(value)}:00</output>
        <button type="button" aria-label={`${label}: más`} onClick={() => onStep(1)}>
          +
        </button>
      </span>
    </div>
  );
}

function Choice<T extends string | number>({
  label,
  options,
  value,
  format,
  onPick,
}: {
  label: string;
  options: readonly T[];
  value: T;
  format: (v: T) => string;
  onPick: (v: T) => void;
}) {
  return (
    <div className="srow col">
      <b>{label}</b>
      <div className="chips">
        {options.map((v) => (
          <button key={v} type="button" className={`ch${value === v ? ' on' : ''}`} aria-pressed={value === v} onClick={() => onPick(v)}>
            {format(v)}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Settings content; `onChange` receives only the fields that change. */
export function SettingsBody({ settings: s, onChange }: { settings: Settings; onChange: (f: Partial<Settings>) => void }) {
  const set = (f: Partial<Settings>) => {
    const changed = (Object.keys(f) as (keyof Settings)[]).some((k) => f[k] !== s[k]);
    if (changed) onChange(f);
  };
  return (
    <>
      <div className="sgrp">
        <div className="sgt">Día</div>
        <Stepper
          label="Empieza el día"
          value={s.dayStartHour}
          onStep={(d) => set({ dayStartHour: Math.max(0, Math.min(s.dayEndHour - MIN_SPAN, s.dayStartHour + d)) })}
        />
        <Stepper
          label="Termina el día"
          value={s.dayEndHour}
          onStep={(d) => set({ dayEndHour: Math.max(s.dayStartHour + MIN_SPAN, Math.min(24, s.dayEndHour + d)) })}
        />
        <Choice
          label="Duración por defecto"
          options={[30, 45, 60, 90] as const}
          value={s.defaultDuration as 30 | 45 | 60 | 90}
          format={formatDuration}
          onPick={(v) => set({ defaultDuration: v })}
        />
        <Choice
          label="Ajuste al arrastrar"
          options={[5, 15, 30] as const}
          value={s.snap as 5 | 15 | 30}
          format={(v) => `${v} min`}
          onPick={(v) => set({ snap: v })}
        />
      </div>
      <div className="sgrp">
        <div className="sgt">Apariencia</div>
        <Choice
          label="Tema"
          options={['dark', 'light'] as const}
          value={s.theme}
          format={(v) => (v === 'dark' ? 'Oscuro' : 'Claro')}
          onPick={(v) => {
            document.body.classList.toggle('lt', v === 'light');
            set({ theme: v });
          }}
        />
        <div className="srow col">
          <b>Colores de las cajas</b>
          <div className="sw5">
            {PALETTE.map((c) => (
              <i key={c} style={{ '--c': `var(--${c})` } as React.CSSProperties} />
            ))}
          </div>
        </div>
      </div>
      <div className="sgrp">
        <div className="sgt">Datos</div>
        <a className="srow" href="/api/export.csv" download="timebly.csv">
          <span>
            <b>Exportar mis datos</b>
            <small>Tareas y cajas en CSV</small>
          </span>
          <span className="chev">›</span>
        </a>
      </div>
      <p className="mut sver">Timebly {VERSION}</p>
    </>
  );
}

export function SettingsSheet() {
  const settings = useSettings();
  const close = useUi((s) => s.closeSheet);
  return (
    <Sheet label="Ajustes" full onClose={close}>
      <div className="shd">
        <h4>Ajustes</h4>
        <button type="button" className="x" aria-label="Cerrar" onClick={close}>
          <IconClose />
        </button>
      </div>
      <SettingsBody settings={settings} onChange={(f) => void app.saveSettings(f)} />
    </Sheet>
  );
}
