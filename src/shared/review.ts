import type { Task, TaskFields } from './types.ts';

/** Dates before `today` that still have unfinished tasks, newest first. */
export const unreviewedDays = (tasks: readonly Task[], today: string): string[] =>
  [...new Set(tasks.filter((t) => t.date < today && !t.done).map((t) => t.date))].sort().reverse();

/** Fields to set when a task moves to another day's brain dump. */
export const carryPatch = (
  toDate: string,
  carried: boolean,
): Pick<TaskFields, 'date' | 'startMin' | 'top' | 'carried'> => ({
  date: toDate,
  startMin: null,
  top: false,
  carried,
});
