import { differenceInCalendarDays } from 'date-fns';
import { addDays, toDate } from './time.ts';
import type { Task, TaskFields } from './types.ts';

/** Dates before `today` that still have unfinished tasks, newest first. */
export const unreviewedDays = (tasks: readonly Task[], today: string): string[] =>
  [...new Set(tasks.filter((t) => t.date < today && !t.done).map((t) => t.date))].sort().reverse();

type CarryState = Pick<TaskFields, 'date' | 'carried'> & { carriedFrom?: string | null };

/**
 * Day a carried task has been pending since. Tasks carried before `carriedFrom` existed only know
 * they came from an earlier day, so they count from the day before.
 */
const carriedOrigin = (t: CarryState): string => t.carriedFrom ?? addDays(t.date, -1);

/** Fields to set when an undone task moves to another day's brain dump. */
export const carryPatch = (
  task: CarryState,
  toDate: string,
): Pick<TaskFields, 'date' | 'startMin' | 'top' | 'carried' | 'carriedFrom'> => ({
  date: toDate,
  startMin: null,
  top: false,
  carried: true,
  carriedFrom: task.carried ? carriedOrigin(task) : task.date,
});

/** Whole calendar days a carried task has been pending on the day it sits in; null if not carried. */
export const carriedDays = (task: CarryState): number | null =>
  task.carried ? Math.max(1, differenceInCalendarDays(toDate(task.date), toDate(carriedOrigin(task)))) : null;
