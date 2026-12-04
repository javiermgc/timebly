import { describe, expect, it } from 'vitest';
import { resolveDay } from './resolve.ts';
import { hlcAt, record, settings } from './test-utils.ts';

const placed = (id: string, startMin: number, lengthMin: number, t: number) =>
  record(id, { startMin, lengthMin }, hlcAt(1), { startMin: hlcAt(t), lengthMin: hlcAt(t) });

describe('resolveDay', () => {
  it('returns nothing for a valid day, including a box ending at 24:00', () => {
    expect(resolveDay([placed('a', 1380, 60, 1), placed('b', 600, 60, 1)], settings, new Set())).toEqual([]);
  });

  it('unboxes the incoming box when it lands on an existing one, even with an older clock', () => {
    const A = placed('A', 600, 60, 5);
    const B = placed('B', 630, 60, 2);
    expect(resolveDay([A, B], settings, new Set(['B']))).toEqual([
      {
        taskId: 'B',
        fields: { startMin: null },
        notice: { kind: 'overlap', taskId: 'B', title: 'B', conflictWith: 'A' },
      },
    ]);
  });

  it('uses placement clocks inside the same group', () => {
    const A = placed('A', 600, 60, 5);
    const B = placed('B', 630, 60, 2);
    expect(resolveDay([A, B], settings, new Set(['A', 'B']))[0]?.taskId).toBe('A');
    expect(resolveDay([A, B], settings, new Set())[0]?.taskId).toBe('A');
  });

  it('ignores dropped tasks', () => {
    const A = record('A', { startMin: 600, lengthMin: 60, dropped: true });
    expect(resolveDay([A, placed('B', 600, 60, 2)], settings, new Set(['B']))).toEqual([]);
  });

  it('removes the incoming fourth star', () => {
    const tops = ['a', 'b', 'c'].map((id, i) => record(id, { top: true }, hlcAt(1), { top: hlcAt(10 + i) }));
    const incoming = record('incoming', { top: true }, hlcAt(1), { top: hlcAt(2) });
    const res = resolveDay([...tops, incoming], settings, new Set(['incoming']));
    expect(res).toEqual([
      {
        taskId: 'incoming',
        fields: { top: false },
        notice: { kind: 'top_limit', taskId: 'incoming', title: 'incoming' },
      },
    ]);
  });

  it('unboxes boxes outside the day range', () => {
    const res = resolveDay([placed('early', 420, 60, 1)], { ...settings, dayStartHour: 8 }, new Set());
    expect(res).toEqual([
      {
        taskId: 'early',
        fields: { startMin: null },
        notice: { kind: 'out_of_range', taskId: 'early', title: 'early' },
      },
    ]);
  });
});
