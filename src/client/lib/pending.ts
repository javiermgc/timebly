import { addDays, dayLabel } from '../../shared/time.ts';

/** "Ayer quedó sin review", "El viernes 27 quedó sin review" or "N días sin review". */
export function pendingTitle(
  days: readonly string[],
  today: string,
  single: (day: string) => string,
): string {
  if (days.length > 1) return `${days.length} días sin review`;
  return single(days[0] === addDays(today, -1) ? 'ayer' : `el ${dayLabel(days[0]!).toLowerCase()}`);
}

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
