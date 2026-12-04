import { describe, expect, it } from 'vitest';
import {
  addDays,
  dayLabel,
  formatDuration,
  hm,
  localToday,
  minutesOfDay,
  monthYear,
  parseHm,
  relativeLabel,
  stripRange,
  weekday,
} from './time.ts';

describe('time helpers', () => {
  it('formats minutes as HH:MM', () => {
    expect(hm(620)).toBe('10:20');
    expect(hm(1440)).toBe('24:00');
    expect(hm(65.9)).toBe('01:05');
    expect(parseHm('07:45')).toBe(465);
  });

  it('formats durations like the mockup', () => {
    expect(formatDuration(45)).toBe('45 min');
    expect(formatDuration(60)).toBe('1 h');
    expect(formatDuration(90)).toBe('1,5 h');
  });

  it('adds calendar days across months and DST', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30');
    expect(addDays('2026-10-25', 1)).toBe('2026-10-26');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('labels days in Spanish', () => {
    expect(weekday('2026-12-01')).toBe(2);
    expect(dayLabel('2026-12-01')).toBe('Martes 1');
    expect(dayLabel('2026-12-02')).toBe('Miércoles 2');
    expect(monthYear('2026-12-15')).toBe('Diciembre 2026');
  });

  it('labels days relative to today', () => {
    const today = '2026-12-01';
    expect(relativeLabel('2026-12-01', today)).toBe('Hoy');
    expect(relativeLabel('2026-12-02', today)).toBe('Mañana');
    expect(relativeLabel('2026-11-30', today)).toBe('Ayer');
    expect(relativeLabel('2026-12-03', today)).toBe('Pasado mañana');
    expect(relativeLabel('2026-12-20', today)).toBe('Diciembre');
  });

  it('computes the week strip range', () => {
    expect(stripRange('2026-12-15')).toEqual({ from: '2026-11-01', to: '2027-01-31' });
  });

  it('reads local date and minutes', () => {
    const d = new Date(2026, 11, 1, 10, 20, 30);
    expect(localToday(d)).toBe('2026-12-01');
    expect(minutesOfDay(d)).toBe(620);
  });
});
