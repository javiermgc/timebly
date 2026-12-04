import { useLiveQuery } from 'dexie-react-hooks';
import { useSyncExternalStore } from 'react';
import { sortedBoxes } from '../../shared/schedule.ts';
import { unreviewedDays } from '../../shared/review.ts';
import { DEFAULT_SETTINGS, toTask, type DaySummary, type Settings, type Task } from '../../shared/types.ts';
import { db, engine } from './app.ts';

const byCreated = (a: Task, b: Task) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
const EMPTY: Task[] = [];

export function useDayTasks(date: string): Task[] {
  return (
    useLiveQuery(
      async () =>
        (await db.tasks.where('date').equals(date).toArray())
          .filter((r) => !r.dropped)
          .map(toTask)
          .sort(byCreated),
      [date],
    ) ?? EMPTY
  );
}

export function useTask(id: string | undefined): Task | undefined {
  return useLiveQuery(async () => {
    const r = id ? await db.tasks.get(id) : undefined;
    return r && !r.dropped ? toTask(r) : undefined;
  }, [id]);
}

export function useDays(from: string, to: string): Map<string, DaySummary> {
  return (
    useLiveQuery(async () => {
      const recs = (await db.tasks.where('date').between(from, to, true, true).toArray()).filter(
        (r) => !r.dropped,
      );
      const map = new Map<string, DaySummary>();
      for (const r of recs) {
        const d = map.get(r.date) ?? { date: r.date, count: 0, dots: [] };
        d.count++;
        map.set(r.date, d);
      }
      for (const d of map.values()) {
        d.dots = sortedBoxes(recs.filter((r) => r.date === d.date))
          .slice(0, 3)
          .map((r) => r.color);
      }
      return map;
    }, [from, to]) ?? new Map<string, DaySummary>()
  );
}

export function useSettings(): Settings {
  return useLiveQuery(async () => (await db.getSettings()).values) ?? DEFAULT_SETTINGS;
}

export function usePending(today: string): { days: string[]; tasks: Task[] } {
  return (
    useLiveQuery(async () => {
      const recs = (await db.tasks.where('date').below(today).toArray()).filter((r) => !r.dropped && !r.done);
      const tasks = recs
        .map(toTask)
        .sort(
          (a, b) =>
            b.date.localeCompare(a.date) || (a.startMin ?? 1e9) - (b.startMin ?? 1e9) || byCreated(a, b),
        );
      return { days: unreviewedDays(tasks, today), tasks };
    }, [today]) ?? { days: [], tasks: EMPTY }
  );
}

export function useSyncStatus(): { status: typeof engine.status; pending: number; online: boolean } {
  const status = useSyncExternalStore(
    (cb) => engine.subscribe(cb),
    () => engine.status,
  );
  const pending = useLiveQuery(() => db.outbox.count()) ?? 0;
  const online = useSyncExternalStore(
    (cb) => {
      addEventListener('online', cb);
      addEventListener('offline', cb);
      return () => {
        removeEventListener('online', cb);
        removeEventListener('offline', cb);
      };
    },
    () => navigator.onLine,
  );
  return { status, pending, online };
}

export const selectBoxes = (tasks: Task[]) => sortedBoxes(tasks);
export const selectTops = (tasks: Task[]) => tasks.filter((t) => t.top).slice(0, 3);
export const selectLive = (tasks: Task[], nowMin: number) =>
  sortedBoxes(tasks).find((t) => t.startMin <= nowMin && t.startMin + t.lengthMin > nowMin);
