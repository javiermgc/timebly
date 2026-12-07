import { describe, expect, it } from 'vitest';
import {
  addDays,
  clock,
  clockParts,
  monthOffset,
  setTimeFormat,
  weekdayInitials,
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

/** Turns non-breaking spaces into plain ones for readable expectations. */
const sp = (s: string) => s.replaceAll('\u00a0', ' ');

describe('clock', () => {
  it('formats 24-hour time as today', () => {
    expect(sp(clock(0, '24h'))).toBe('00:00');
    expect(sp(clock(810, '24h'))).toBe('13:30');
    expect(sp(clock(1440, '24h'))).toBe('24:00');
  });

  it('formats 12-hour time with a. m. / p. m. and non-breaking spaces', () => {
    expect(sp(clock(0, '12h'))).toBe('12:00 a. m.');
    expect(sp(clock(65, '12h'))).toBe('1:05 a. m.');
    expect(sp(clock(720, '12h'))).toBe('12:00 p. m.');
    expect(sp(clock(810, '12h'))).toBe('1:30 p. m.');
    expect(sp(clock(1439, '12h'))).toBe('11:59 p. m.');
    expect(sp(clock(1440, '12h'))).toBe('12:00 a. m.');
    expect(clock(810, '12h')).toBe('1:30\u00a0p.\u00a0m.');
    expect(clockParts(810, '12h')).toEqual(['1:30', 'p.\u00a0m.']);
    expect(clockParts(810, '24h')).toEqual(['13:30', '']);
  });

  it('follows the format set for the app by default', () => {
    setTimeFormat('12h');
    expect(sp(clock(810))).toBe('1:30 p. m.');
    setTimeFormat('24h');
    expect(sp(clock(810))).toBe('13:30');
  });
});

describe('week start', () => {
  it('orders weekday initials from the chosen first day', () => {
    expect(weekdayInitials(1)).toEqual(['L', 'M', 'X', 'J', 'V', 'S', 'D']);
    expect(weekdayInitials(0)).toEqual(['D', 'L', 'M', 'X', 'J', 'V', 'S']);
  });

  it('pads the month grid to the chosen first day', () => {
    // 1 December 2026 is a Tuesday; 1 November 2026 a Sunday.
    expect(monthOffset('2026-12-01', 1)).toBe(1);
    expect(monthOffset('2026-12-01', 0)).toBe(2);
    expect(monthOffset('2026-11-01', 1)).toBe(6);
    expect(monthOffset('2026-11-01', 0)).toBe(0);
  });
});
