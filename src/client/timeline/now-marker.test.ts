import { describe, expect, it } from 'vitest';
import { fusion, interpolateY, markerColor, nearestRow, timelineEntries } from './now-marker.ts';

describe('interpolateY', () => {
  const A = [
    [600, 0],
    [660, 288],
    [720, 300],
  ] as const;
  it('interpolates between anchors', () => {
    expect(interpolateY(A, 630)).toBe(144);
    expect(interpolateY(A, 690)).toBe(294);
  });
  it('clamps before the first and after the last anchor', () => {
    expect(interpolateY(A, 500)).toBe(0);
    expect(interpolateY(A, 900)).toBe(300);
    expect(interpolateY([], 600)).toBe(0);
  });
});

describe('fusion', () => {
  it('goes from 1 when touching to 0 at the radius', () => {
    expect(fusion(0, 51)).toBe(1);
    expect(fusion(51, 51)).toBe(0);
    expect(fusion(25.5, 51)).toBe(0.5);
    expect(fusion(80, 51)).toBe(0);
  });
});

describe('nearestRow', () => {
  const rows = [
    { id: 'a', top: 0, bottom: 100 },
    { id: 'b', top: 140, bottom: 200 },
  ];
  it('picks the row containing y with distance 0', () => {
    expect(nearestRow(rows, 150)).toMatchObject({ id: 'b', distance: 0 });
  });
  it('picks the closest row otherwise', () => {
    expect(nearestRow(rows, 110)).toMatchObject({ id: 'a', distance: 10 });
    expect(nearestRow([], 10)).toBeNull();
  });
});

describe('markerColor', () => {
  const t = { color: 'sky' as const, done: false, date: '2026-12-01', startMin: 600, lengthMin: 60 };
  it('uses the task colour, dimmed when done on mobile', () => {
    expect(markerColor(t, 'mobile', 620)).toBe('var(--sky)');
    expect(markerColor({ ...t, done: true }, 'mobile', 620)).toBe('color-mix(in srgb,var(--sky) 40%,var(--bg))');
    expect(markerColor(undefined, 'mobile', 620)).toBe('var(--rail)');
  });
  it('dims past boxes on desktop', () => {
    expect(markerColor(t, 'desktop', 620, '2026-12-01')).toBe('var(--sky)');
    expect(markerColor(t, 'desktop', 660, '2026-12-01')).toBe('color-mix(in srgb,var(--sky) 56%,var(--s1))');
    expect(markerColor(t, 'desktop', 0, '2026-12-02')).toContain('56%');
  });
});

describe('timelineEntries', () => {
  it('adds gaps of 30 minutes or more around boxes', () => {
    const boxes = [
      { startMin: 420, lengthMin: 30 },
      { startMin: 465, lengthMin: 15 },
      { startMin: 600, lengthMin: 60 },
    ];
    expect(timelineEntries(boxes, 300, 720).map((e) => (e.kind === 'gap' ? `${e.startMin}-${e.endMin}` : e.task.startMin))).toEqual([
      '300-420',
      420,
      465,
      '480-600',
      600,
      '660-720',
    ]);
  });
});
