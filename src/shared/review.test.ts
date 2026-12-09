import { describe, expect, it } from 'vitest';
import { carriedDays, carryPatch, unreviewedDays } from './review.ts';
import { toTask } from './types.ts';
import { record } from './test-utils.ts';

describe('review rules', () => {
  it('lists past days with unfinished tasks, newest first', () => {
    const tasks = [
      record('a', { date: '2026-11-27' }),
      record('b', { date: '2026-11-28', done: true }),
      record('c', { date: '2026-11-30' }),
      record('d', { date: '2026-12-01' }),
      record('e', { date: '2026-11-30' }),
    ].map(toTask);
    expect(unreviewedDays(tasks, '2026-12-01')).toEqual(['2026-11-30', '2026-11-27']);
  });

  it('builds the carry patch, remembering the day the task was first left undone', () => {
    expect(carryPatch({ date: '2026-11-28', carried: false, carriedFrom: null }, '2026-12-01')).toEqual({
      date: '2026-12-01',
      startMin: null,
      top: false,
      carried: true,
      carriedFrom: '2026-11-28',
    });
    // Carrying again keeps the original day.
    expect(
      carryPatch({ date: '2026-11-29', carried: true, carriedFrom: '2026-11-28' }, '2026-11-30').carriedFrom,
    ).toBe('2026-11-28');
    // Tasks carried before the origin was stored count from the day before.
    expect(carryPatch({ date: '2026-11-29', carried: true }, '2026-11-30').carriedFrom).toBe('2026-11-28');
  });

  it('counts how many days a carried task has been pending', () => {
    expect(carriedDays({ date: '2026-12-01', carried: false, carriedFrom: null })).toBeNull();
    expect(carriedDays({ date: '2026-12-01', carried: true, carriedFrom: '2026-11-30' })).toBe(1);
    expect(carriedDays({ date: '2026-12-01', carried: true, carriedFrom: '2026-11-27' })).toBe(4);
    expect(carriedDays({ date: '2026-12-01', carried: true })).toBe(1);
    expect(carriedDays({ date: '2026-12-01', carried: true, carriedFrom: null })).toBe(1);
    // Calendar days, not 24 h periods: the DST change (Europe, 25 → 26 Oct 2026) still counts as 1.
    expect(carriedDays({ date: '2026-10-26', carried: true, carriedFrom: '2026-10-25' })).toBe(1);
    expect(carriedDays({ date: '2027-01-02', carried: true, carriedFrom: '2026-12-30' })).toBe(3);
  });
});
