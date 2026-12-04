import {
  addDays as dfAddDays,
  endOfMonth,
  format,
  getDay,
  parseISO,
  startOfMonth,
  subMonths,
  addMonths,
} from 'date-fns';
import { es } from 'date-fns/locale';

const ISO = 'yyyy-MM-dd';
/** Parses a `YYYY-MM-DD` string as a local calendar date. */
export const toDate = (date: string): Date => parseISO(date);
export const toIso = (d: Date): string => format(d, ISO);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const p2 = (n: number) => String(n).padStart(2, '0');

export const addDays = (date: string, n: number): string => toIso(dfAddDays(toDate(date), n));
/** 0 = Sunday … 6 = Saturday. */
export const weekday = (date: string): number => getDay(toDate(date));

export const hm = (min: number): string => {
  const m = Math.floor(min);
  return `${p2(Math.floor(m / 60))}:${p2(m % 60)}`;
};
export const parseHm = (s: string): number => {
  const [h = '0', m = '0'] = s.split(':');
  return Number(h) * 60 + Number(m);
};
export const formatDuration = (min: number): string =>
  min < 60 ? `${min} min` : `${String(min / 60).replace('.', ',')} h`;

/** "Martes 1" */
export const dayLabel = (date: string): string => cap(format(toDate(date), 'EEEE d', { locale: es }));
/** "Diciembre" */
export const monthName = (date: string): string => cap(format(toDate(date), 'LLLL', { locale: es }));
/** "Diciembre 2026" */
export const monthYear = (date: string): string => cap(format(toDate(date), 'LLLL yyyy', { locale: es }));

/** Hoy / Mañana / Ayer / Pasado mañana, else the capitalised month name. */
export const relativeLabel = (date: string, today: string): string => {
  if (date === today) return 'Hoy';
  if (date === addDays(today, 1)) return 'Mañana';
  if (date === addDays(today, -1)) return 'Ayer';
  if (date === addDays(today, 2)) return 'Pasado mañana';
  return monthName(date);
};

/** Days shown in the week strip: 1st of the previous month → last day of the next month. */
export const stripRange = (selected: string): { from: string; to: string } => {
  const d = toDate(selected);
  return { from: toIso(startOfMonth(subMonths(d, 1))), to: toIso(endOfMonth(addMonths(d, 1))) };
};

export const daysBetween = (from: string, to: string): string[] => {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
};

export const localToday = (now: Date): string => toIso(now);
export const minutesOfDay = (now: Date): number => now.getHours() * 60 + now.getMinutes();
