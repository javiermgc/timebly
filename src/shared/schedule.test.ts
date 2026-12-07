import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type Placed } from './types.ts';
import {
  boxesOutside,
  dayBounds,
  findOverlap,
  fitsInDay,
  freeLength,
  freeSlots,
  gaps,
  overlaps,
  snap,
  sortedBoxes,
} from './schedule.ts';

const s = DEFAULT_SETTINGS; // 05:00–24:00
const box = (id: string, startMin: number | null, lengthMin: number): Placed => ({ id, startMin, lengthMin });
const day = [box('a', 600, 60), box('b', 660, 60), box('c', 810, 60), box('u', null, 30)];

describe('schedule helpers', () => {
  it('checks the day range, including the 24:00 edge', () => {
    expect(dayBounds(s)).toEqual([300, 1440]);
    expect(fitsInDay(1380, 60, s)).toBe(true);
    expect(fitsInDay(1390, 60, s)).toBe(false);
    expect(fitsInDay(290, 30, s)).toBe(false);
  });

  it('detects overlaps; touching boxes do not overlap', () => {
    expect(overlaps({ startMin: 600, lengthMin: 60 }, { startMin: 660, lengthMin: 30 })).toBe(false);
    expect(overlaps({ startMin: 600, lengthMin: 61 }, { startMin: 660, lengthMin: 30 })).toBe(true);
    expect(findOverlap(day, { startMin: 630, lengthMin: 30 })?.id).toBe('a');
    expect(findOverlap(day, { id: 'a', startMin: 630, lengthMin: 30 })).toBeUndefined();
    expect(findOverlap(day, { startMin: 720, lengthMin: 90 })).toBeUndefined();
  });

  it('lists free slots in 30-minute steps from now', () => {
    expect(freeSlots(day, 60, s, { fromMin: 620, limit: 3 })).toEqual([720, 750, 870]);
    expect(freeSlots(day, 60, s, { limit: 2 })).toEqual([300, 330]);
    expect(freeSlots([], 60, s, { fromMin: 1400 })).toEqual([]);
    // 15-minute boxes step by 15 and fill quarter-hour gaps.
    const tight = [box('a', 600, 45), box('b', 660, 60)];
    expect(freeSlots(tight, 15, s, { fromMin: 590, limit: 3 })).toEqual([645, 720, 735]);
    expect(freeSlots(tight, 30, s, { fromMin: 590, limit: 1 })).toEqual([720]);
  });

  it('measures free length up to the next box, capped at 120', () => {
    expect(freeLength(day, 720, s)).toBe(90);
    expect(freeLength(day, 300, s)).toBe(120);
    expect(freeLength(day, 1400, s)).toBe(40);
  });

  it('lists gaps of at least 30 minutes', () => {
    expect(gaps([], s)).toEqual([{ startMin: 300, endMin: 1440 }]);
    expect(gaps(day, s)).toEqual([
      { startMin: 300, endMin: 600 },
      { startMin: 720, endMin: 810 },
      { startMin: 870, endMin: 1440 },
    ]);
    expect(gaps([box('x', 300, 1110), box('y', 1430, 10)], s)).toEqual([]);
  });

  it('snaps to the step', () => {
    expect(snap(637, 15)).toBe(630);
    expect(snap(638, 15)).toBe(645);
    expect(snap(637, 5)).toBe(635);
  });

  it('sorts boxes and finds the ones outside the range', () => {
    expect(sortedBoxes(day).map((t) => t.id)).toEqual(['a', 'b', 'c']);
    expect(boxesOutside(day, { ...s, dayStartHour: 11 }).map((t) => t.id)).toEqual(['a']);
  });
});
