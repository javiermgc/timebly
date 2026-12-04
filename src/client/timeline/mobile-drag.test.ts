import { describe, expect, it } from 'vitest';
import { buildAnchors, minToYAnchored, yToMin, type AnchorEntry } from './mobile-drag.ts';

const entries: AnchorEntry[] = [
  { kind: 'row', top: 400, bottom: 688, start: 660, end: 720 },
  {
    kind: 'gap',
    top: 700,
    bottom: 810,
    labelY: 720,
    start: 720,
    end: 810,
    slots: [
      { y: 750, min: 750 },
      { y: 780, min: 780 },
    ],
  },
];

describe('buildAnchors', () => {
  it('flattens rows, gap labels and slots in order', () => {
    expect(buildAnchors(entries)).toEqual([
      [400, 660],
      [688, 720],
      [700, 720],
      [720, 720],
      [750, 750],
      [780, 780],
      [810, 810],
    ]);
  });
});

describe('yToMin / minToYAnchored', () => {
  const A = buildAnchors(entries);
  it('maps slot centres to their minutes and back', () => {
    expect(yToMin(A, 750)).toBe(750);
    expect(yToMin(A, 780)).toBe(780);
    expect(minToYAnchored(A, 750)).toBe(750);
    expect(yToMin(A, 544)).toBe(690);
  });
  it('extrapolates 30 minutes per 34 px outside the anchors', () => {
    expect(yToMin(A, 366)).toBe(630);
    expect(yToMin(A, 844)).toBe(840);
    expect(minToYAnchored(A, 630)).toBe(366);
    expect(minToYAnchored(A, 840)).toBe(844);
  });
});
