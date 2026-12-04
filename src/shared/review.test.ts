import { describe, expect, it } from 'vitest';
import { carryPatch, unreviewedDays } from './review.ts';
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

  it('builds the carry patch', () => {
    expect(carryPatch('2026-12-01', true)).toEqual({
      date: '2026-12-01',
      startMin: null,
      top: false,
      carried: true,
    });
  });
});
