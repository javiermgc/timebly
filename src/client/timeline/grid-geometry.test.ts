import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../shared/types.ts';
import { boxRect, dropPos, edgeVelocity, initialScroll, posFromRect } from './grid-geometry.ts';

const s = DEFAULT_SETTINGS; // 05:00–24:00, snap 15

describe('posFromRect', () => {
  it('maps a box rect back to minutes', () => {
    expect(posFromRect(2 + ((600 - 300) / 30) * 60, 120 - 4, s)).toEqual([600, 60]);
    const r = boxRect({ startMin: 615, lengthMin: 45 }, 300);
    expect(posFromRect(r.top, r.height, s)).toEqual([615, 45]);
  });
  it('snaps to the configured step', () => {
    const top = 2 + ((614 - 300) / 30) * 60; // 10:14
    expect(posFromRect(top, 116, { ...s, snap: 30 })[0]).toBe(600);
    expect(posFromRect(top, 116, s)[0]).toBe(615);
  });
  it('clamps length to 15 minutes and to the end of the day', () => {
    expect(posFromRect(602, 4, s)[1]).toBe(15);
    expect(posFromRect(2 + ((1410 - 300) / 30) * 60, 236, s)).toEqual([1410, 30]);
  });
});

describe('dropPos', () => {
  it('floors to the snap and uses at least 30 minutes', () => {
    expect(dropPos(((990 - 300) / 30) * 60 + 20, 15, s)).toEqual([990, 30]);
  });
  it('keeps the box inside the day', () => {
    expect(dropPos(((1435 - 300) / 30) * 60, 60, s)).toEqual([1380, 60]);
  });
});

describe('edgeVelocity', () => {
  const r = { top: 100, bottom: 600 };
  it('scrolls near the edges only', () => {
    expect(edgeVelocity(r, 300)).toBe(0);
    expect(edgeVelocity(r, 104)).toBe(-13);
    expect(edgeVelocity(r, 600)).toBe(14);
  });
});

describe('initialScroll', () => {
  const tasks = [{ startMin: 420, lengthMin: 30 }];
  it('prefers now, then the first box, then two hours in', () => {
    expect(initialScroll(tasks, 620, s)).toBe(((620 - 300) / 30) * 60 - 70);
    expect(initialScroll(tasks, null, s)).toBe(((420 - 300) / 30) * 60 - 70);
    expect(initialScroll([], 200, s)).toBe(240 - 70);
  });
});
