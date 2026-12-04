import { describe, expect, it } from 'vitest';
import { applyOp, applySettingsOp, mergeRecord, mergeSettings, newSettingsRecord } from './merge.ts';
import { createOp, hlcAt, op, record, uuid } from './test-utils.ts';

describe('task merge', () => {
  it('creates a record from a create op with defaults', () => {
    const id = uuid();
    const r = applyOp(undefined, createOp(id, { title: 'A' }, hlcAt(1)));
    expect(r).toMatchObject({ id, title: 'A', startMin: null, done: false, top: false, dropped: false });
    expect(r?.clocks.done).toBe(hlcAt(1));
  });

  it('ignores a patch for an unknown task', () => {
    expect(applyOp(undefined, op(uuid(), { done: true }, hlcAt(1)))).toBeUndefined();
  });

  it('lets the newest clock win per field, even when it arrives first', () => {
    const id = uuid();
    let r = applyOp(undefined, createOp(id, { title: 'A' }, hlcAt(1)));
    r = applyOp(r, op(id, { title: 'Desk' }, hlcAt(5)));
    r = applyOp(r, op(id, { title: 'Phone', done: true }, hlcAt(3)));
    expect(r).toMatchObject({ title: 'Desk', done: true });
  });

  it('keeps a delete when another field is edited later', () => {
    const id = uuid();
    let r = applyOp(record(id), op(id, { dropped: true }, hlcAt(4)));
    r = applyOp(r, op(id, { title: 'x' }, hlcAt(6)));
    expect(r).toMatchObject({ dropped: true, title: 'x' });
  });

  it('merges records commutatively and idempotently', () => {
    const a = record('t', { title: 'A', done: true }, hlcAt(1), { title: hlcAt(5) });
    const b = record('t', { title: 'B', done: false }, hlcAt(1), { done: hlcAt(7) });
    const m = mergeRecord(a, b);
    expect(m).toEqual(mergeRecord(b, a));
    expect(m).toMatchObject({ title: 'A', done: false });
    expect(mergeRecord(m, m)).toEqual(m);
    expect(mergeRecord(a, a)).toEqual(a);
  });
});

describe('settings merge', () => {
  it('applies per key by clock and merges', () => {
    let s = newSettingsRecord();
    s = applySettingsOp(s, { opId: uuid(), hlc: hlcAt(5), entity: 'settings', fields: { snap: 30 } });
    s = applySettingsOp(s, {
      opId: uuid(),
      hlc: hlcAt(3),
      entity: 'settings',
      fields: { snap: 5, theme: 'light' },
    });
    expect(s.values).toMatchObject({ snap: 30, theme: 'light' });
    const other = applySettingsOp(newSettingsRecord(), {
      opId: uuid(),
      hlc: hlcAt(9),
      entity: 'settings',
      fields: { dayStartHour: 7 },
    });
    expect(mergeSettings(s, other)).toEqual(mergeSettings(other, s));
    expect(mergeSettings(s, other).values).toMatchObject({ snap: 30, theme: 'light', dayStartHour: 7 });
  });
});
