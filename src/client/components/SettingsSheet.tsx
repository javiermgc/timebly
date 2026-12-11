import { formatDuration } from '../../shared/time.ts';
import { PALETTE, type Settings } from '../../shared/types.ts';
import { app, db } from '../lib/app.ts';
import { canVibrate, unlockAudio, useFeedbackPrefs } from '../lib/feedback.ts';
import { disablePush, enablePush } from '../lib/push.ts';
import { S } from '../lib/strings.ts';
import { showToast } from '../lib/toast.ts';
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

function Toggle({
  label,
  sub,
  on,
  onChange,
}: {
  label: string;
  sub: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button type="button" className="srow" role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      <span>
        <b>{label}</b>
        <small>{sub}</small>
      </span>
      <i className={`tgl${on ? ' on' : ''}`} />
    </button>
  );
}

type NotifyKey = 'notifyBoxStart' | 'reviewReminder';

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
          <button
            key={v}
            type="button"
            className={`ch${value === v ? ' on' : ''}`}
            aria-pressed={value === v}
            onClick={() => onPick(v)}
          >
            {format(v)}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Sound and vibration: stored on this device only. Vibration is hidden where the browser can't vibrate. */
function FeedbackGroup() {
  const { sound, vibration, set } = useFeedbackPrefs();
  return (
    <div className="sgrp">
      <div className="sgt">Sonido y vibración</div>
      <Toggle
        label="Sonidos"
        sub="Al completar, empezar o soltar una caja y en errores"
        on={sound}
        onChange={(on) => {
          set({ sound: on });
          if (on) unlockAudio();
        }}
      />
      {canVibrate() && (
        <Toggle
          label="Vibración"
          sub="Una vibración corta en los mismos momentos"
          on={vibration}
          onChange={(on) => set({ vibration: on })}
        />
      )}
    </div>
  );
}

/** A change computed from the latest saved settings (so quick repeated taps add up). */
export type SettingsUpdate = (current: Settings) => Partial<Settings>;

/** Settings content. */
export function SettingsBody({
  settings: s,
  onChange,
  onNotify,
}: {
  settings: Settings;
  onChange: (update: SettingsUpdate) => void;
  /** Turning a notification on needs this device's permission and subscription first. */
  onNotify: (key: NotifyKey, on: boolean) => void;
}) {
  const set = (update: SettingsUpdate) => onChange(update);
  return (
    <>
      <div className="sgrp">
        <div className="sgt">Día</div>
        <Stepper
          label="Empieza el día"
          value={s.dayStartHour}
          onStep={(d) =>
            set((c) => ({ dayStartHour: Math.max(0, Math.min(c.dayEndHour - MIN_SPAN, c.dayStartHour + d)) }))
          }
        />
        <Stepper
          label="Termina el día"
          value={s.dayEndHour}
          onStep={(d) =>
            set((c) => ({ dayEndHour: Math.max(c.dayStartHour + MIN_SPAN, Math.min(24, c.dayEndHour + d)) }))
          }
        />
        <Choice
          label="Duración por defecto"
          options={[30, 45, 60, 90] as const}
          value={s.defaultDuration as 30 | 45 | 60 | 90}
          format={formatDuration}
          onPick={(v) => set(() => ({ defaultDuration: v }))}
        />
        <Choice
          label="Ajuste al arrastrar"
          options={[5, 15, 30] as const}
          value={s.snap}
          format={(v) => `${v} min`}
          onPick={(v) => set(() => ({ snap: v }))}
        />
      </div>
      <div className="sgrp">
        <div className="sgt">Review</div>
        <Toggle
          label="Recordatorio de la review"
          sub={`Cada día a las ${p2(s.reviewHour)}:00`}
          on={s.reviewReminder}
          onChange={(on) => onNotify('reviewReminder', on)}
        />
        {s.reviewReminder && (
          <Stepper
            label="Hora del recordatorio"
            value={s.reviewHour}
            onStep={(d) => set((c) => ({ reviewHour: Math.max(0, Math.min(23, c.reviewHour + d)) }))}
          />
        )}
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
            set(() => ({ theme: v }));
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
        <div className="sgt">Avisos</div>
        <Toggle
          label="Aviso al empezar cada caja"
          sub="Notificación a la hora de inicio"
          on={s.notifyBoxStart}
          onChange={(on) => onNotify('notifyBoxStart', on)}
        />
      </div>
      <FeedbackGroup />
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

/** Settings writes run one after another, each from the latest saved values. */
let queue: Promise<unknown> = Promise.resolve();
const enqueue = (job: () => Promise<void>) => (queue = queue.then(job, job));

async function applyUpdate(update: SettingsUpdate): Promise<void> {
  const current = (await db.getSettings()).values;
  const f = update(current);
  const changed = (Object.keys(f) as (keyof Settings)[]).filter((k) => f[k] !== current[k]);
  if (changed.length) await app.saveSettings(Object.fromEntries(changed.map((k) => [k, f[k]])));
}

export function SettingsSheet() {
  const settings = useSettings();
  const close = useUi((s) => s.closeSheet);
  return (
    <Sheet
      label="Ajustes"
      full
      onClose={close}
      header={
        <div className="shd">
          <h4>Ajustes</h4>
          <button type="button" className="x" aria-label="Cerrar" onClick={close}>
            <IconClose />
          </button>
        </div>
      }
    >
      <SettingsBody
        settings={settings}
        onChange={(update) => void enqueue(() => applyUpdate(update))}
        onNotify={async (key, on) => {
          if (on) {
            const r = await enablePush();
            if (r !== 'on') return showToast(S.push[r]);
          }
          await enqueue(() => applyUpdate(() => ({ [key]: on })));
          const other = key === 'notifyBoxStart' ? settings.reviewReminder : settings.notifyBoxStart;
          if (!on && !other) await disablePush();
        }}
      />
    </Sheet>
  );
}
