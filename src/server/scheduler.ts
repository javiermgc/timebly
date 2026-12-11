import { clock } from '../shared/time.ts';
import type { Settings, Task } from '../shared/types.ts';

export interface DueNotification {
  key: string;
  title: string;
  body: string;
}

/** Local calendar date and minute of day for `tz` at `now`. */
export function localNow(now: Date, tz: string): { date: string; minute: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minute: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

/** A minute counts as "now" for two minutes, so one missed tick of the 30 s loop does not drop a notification. */
const GRACE_MIN = 2;
const within = (now: number, at: number) => now >= at && now < at + GRACE_MIN;

/**
 * Notifications due at `now` in time zone `tz`, given that day's live tasks. Keys already in `sent` are skipped.
 */
export function dueNotifications(
  now: Date,
  tz: string,
  tasks: readonly Task[],
  settings: Settings,
  sent: ReadonlySet<string>,
): DueNotification[] {
  const { date, minute } = localNow(now, tz);
  const out: DueNotification[] = [];
  const today = tasks.filter((t) => t.date === date);
  if (settings.notifyBoxStart) {
    for (const t of today) {
      if (t.done || t.startMin == null || !within(minute, t.startMin)) continue;
      out.push({
        key: `box:${t.id}:${date}:${t.startMin}`,
        title: `Empieza «${t.title}»`,
        body: `${clock(t.startMin, settings.timeFormat)}–${clock(t.startMin + t.lengthMin, settings.timeFormat)}`,
      });
    }
  }
  if (settings.reviewReminder && within(minute, settings.reviewHour * 60)) {
    const left = today.filter((t) => !t.done).length;
    if (left > 0) {
      out.push({
        key: `review:${date}`,
        title: 'Hora de la review',
        body: `${left} ${left === 1 ? 'tarea' : 'tareas'} sin cerrar`,
      });
    }
  }
  return out.filter((n) => !sent.has(n.key));
}
