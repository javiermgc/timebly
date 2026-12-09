import { useState } from 'react';
import { dayBounds, findOverlap, fitsInDay, freeSlots } from '../../shared/schedule.ts';
import { formatDuration, hm, parseHm } from '../../shared/time.ts';
import type { Settings, Task } from '../../shared/types.ts';
import { app } from '../lib/app.ts';
import { useClock } from '../lib/clock.ts';
import { useDayTasks, useSettings, useTask } from '../lib/hooks.ts';
import { S } from '../lib/strings.ts';
import { showToast } from '../lib/toast.ts';
import { cue } from '../lib/feedback.ts';
import { useUi } from '../lib/ui-store.ts';
import { Sheet } from './Sheet.tsx';

const PRESETS = [15, 30, 60, 90, 120];
const clampDuration = (v: number) => Math.min(600, Math.max(15, Math.round(v / 5) * 5));

interface PickerProps {
  task: Task;
  tasks: readonly Task[];
  settings: Settings;
  /** Earliest start offered (now, when boxing today). */
  fromMin?: number;
  onPlace: (startMin: number, lengthMin: number) => void;
}

/** Duration chips, free slots and a custom time for one task. Validates before calling `onPlace`. */
export function BoxPicker({ task, tasks, settings, fromMin, onPlace }: PickerProps) {
  const initial = task.startMin != null ? task.lengthMin : settings.defaultDuration;
  const [len, setLen] = useState(initial);
  const [custom, setCustom] = useState(!PRESETS.includes(initial));
  const slots = freeSlots(tasks, len, settings, { fromMin, limit: 6, ignoreId: task.id });
  const [a, z] = dayBounds(settings);
  const [time, setTime] = useState(() => hm(slots[0] ?? a));

  const placeCustom = () => {
    if (!/^\d{2}:\d{2}$/.test(time)) return;
    const m = parseHm(time);
    const fits = fitsInDay(m, len, settings);
    const hit = fits ? findOverlap(tasks, { id: task.id, startMin: m, lengthMin: len }) : undefined;
    const err = !fits
      ? S.outOfRange(a, z)
      : hit
        ? S.overlapWith(hit.title, hit.startMin, hit.lengthMin)
        : null;
    if (err) {
      cue('error');
      return showToast(err);
    }
    onPlace(m, len);
  };

  return (
    <>
      <h4>Dar caja a «{task.title}»</h4>
      <p className="mut">Al recibir caja, se tacha del brain dump.</p>
      <div className="lab">Duración</div>
      <div className="chips">
        {PRESETS.map((v) => (
          <button
            key={v}
            type="button"
            className={`ch${!custom && len === v ? ' on' : ''}`}
            onClick={() => {
              setCustom(false);
              setLen(v);
            }}
          >
            {formatDuration(v)}
          </button>
        ))}
        <button type="button" className={`ch${custom ? ' on' : ''}`} onClick={() => setCustom(true)}>
          Otra
        </button>
      </div>
      {custom && (
        <div className="crow">
          <input
            className="ci"
            type="number"
            inputMode="numeric"
            min={15}
            max={600}
            step={5}
            defaultValue={len}
            aria-label="Duración en minutos"
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v) && v > 0) setLen(clampDuration(v));
            }}
          />
          <span className="mut">minutos</span>
        </div>
      )}
      <div className="lab">Huecos libres</div>
      <div className="chips">
        {slots.length ? (
          slots.map((m) => (
            <button key={m} type="button" className="ch" onClick={() => onPlace(m, len)}>
              {hm(m)}–{hm(m + len)}
            </button>
          ))
        ) : (
          <p className="mut">No hay huecos de esa duración.</p>
        )}
      </div>
      <div className="lab">Otra hora</div>
      <div className="crow">
        <input
          className="ci"
          type="time"
          step={300}
          min={hm(a)}
          max={hm(Math.min(z, 1440) - 5)}
          value={time}
          aria-label="Hora de inicio"
          onChange={(e) => setTime(e.target.value)}
        />
        <button type="button" className="ch on" onClick={placeCustom}>
          Asignar {formatDuration(len)}
        </button>
      </div>
    </>
  );
}

export function BoxSheet({ id }: { id: string }) {
  const task = useTask(id);
  const tasks = useDayTasks(task?.date ?? '');
  const settings = useSettings();
  const { today, nowMin } = useClock();
  const close = useUi((s) => s.closeSheet);
  if (!task) return null;
  return (
    <Sheet label="Asignar caja" onClose={close}>
      <BoxPicker
        task={task}
        tasks={tasks}
        settings={settings}
        fromMin={task.date === today ? nowMin : undefined}
        onPlace={async (startMin, lengthMin) => {
          if (await app.update(id, { startMin, lengthMin })) {
            close();
            showToast(S.boxed(task.title, startMin));
          }
        }}
      />
      <button type="button" className="ghost" onClick={close}>
        Cancelar
      </button>
    </Sheet>
  );
}
