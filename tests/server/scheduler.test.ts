import { describe, expect, it } from 'vitest';
import { dueNotifications, localNow } from '../../src/server/scheduler.ts';
import { DEFAULT_SETTINGS, type Task } from '../../src/shared/types.ts';

const task = (
  id: string,
  title: string,
  startMin: number | null,
  done = false,
  date = '2026-12-01',
): Task => ({
  id,
  date,
  title,
  startMin,
  lengthMin: 60,
  color: 'sky',
  done,
  top: false,
  carried: false,
  carriedFrom: null,
  createdAt: '2026-12-01T08:00:00.000Z',
});

const tz = 'Europe/Madrid';
const tasks = [
  task('a', 'Revisión de diseño', 600),
  task('b', 'Rutina', 600, true, '2026-11-30'),
  task('c', 'Hecha', 600, true),
  task('d', 'Sin caja', null),
];

describe('localNow', () => {
  it('converts to the device time zone', () => {
    expect(localNow(new Date('2026-12-01T09:00:00Z'), tz)).toEqual({ date: '2026-12-01', minute: 600 });
    expect(localNow(new Date('2026-11-30T23:30:00Z'), tz)).toEqual({ date: '2026-12-01', minute: 30 });
  });
});

describe('dueNotifications', () => {
  const at = new Date('2026-12-01T09:00:00Z'); // 10:00 in Madrid

  it('announces boxes starting now, skipping done ones', () => {
    expect(dueNotifications(at, tz, tasks, DEFAULT_SETTINGS, new Set())).toEqual([
      { key: 'box:a:2026-12-01:600', title: 'Empieza «Revisión de diseño»', body: '10:00–11:00' },
    ]);
  });

  it('does not repeat a sent notification and tolerates one late tick', () => {
    expect(dueNotifications(at, tz, tasks, DEFAULT_SETTINGS, new Set(['box:a:2026-12-01:600']))).toEqual([]);
    expect(
      dueNotifications(new Date('2026-12-01T09:01:30Z'), tz, tasks, DEFAULT_SETTINGS, new Set()),
    ).toHaveLength(1);
    expect(
      dueNotifications(new Date('2026-12-01T09:02:00Z'), tz, tasks, DEFAULT_SETTINGS, new Set()),
    ).toHaveLength(0);
  });

  it('uses the 12-hour format when chosen', () => {
    const [n] = dueNotifications(at, tz, tasks, { ...DEFAULT_SETTINGS, timeFormat: '12h' }, new Set());
    expect(n?.body.replaceAll('\u00a0', ' ')).toBe('10:00 a. m.–11:00 a. m.');
  });

  it('respects the setting', () => {
    expect(
      dueNotifications(at, tz, tasks, { ...DEFAULT_SETTINGS, notifyBoxStart: false }, new Set()),
    ).toEqual([]);
  });

  it('reminds of the review at the chosen hour with today’s undone tasks', () => {
    const nine = new Date('2026-12-01T20:00:00Z'); // 21:00 in Madrid
    expect(dueNotifications(nine, tz, tasks, DEFAULT_SETTINGS, new Set())).toEqual([
      { key: 'review:2026-12-01', title: 'Hora de la review', body: '2 tareas sin cerrar' },
    ]);
    expect(
      dueNotifications(nine, tz, tasks, { ...DEFAULT_SETTINGS, reviewReminder: false }, new Set()),
    ).toEqual([]);
    expect(dueNotifications(nine, tz, [task('c', 'Hecha', 600, true)], DEFAULT_SETTINGS, new Set())).toEqual(
      [],
    );
  });
});
