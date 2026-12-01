import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { openDb } from '../../src/server/db.ts';
import { MIGRATIONS, migrate } from '../../src/server/migrations.ts';
import { ServerStore } from '../../src/server/store.ts';
import { DEFAULT_SETTINGS } from '../../src/shared/types.ts';
import { record } from '../../src/shared/test-utils.ts';

const fresh = () => new ServerStore(openDb(':memory:'));

describe('ServerStore', () => {
  it('migrates idempotently', () => {
    const db = openDb(':memory:');
    migrate(db);
    migrate(db);
    expect(db.pragma('user_version', { simple: true })).toBe(MIGRATIONS.length);
  });

  it('keeps sequence numbers increasing across reopen', () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tb-')), 'x.db');
    const a = new ServerStore(openDb(file));
    const s1 = a.nextSeq();
    const s2 = a.nextSeq();
    expect(s2).toBeGreaterThan(s1);
    const node = a.nodeId();
    a.close();
    const b = new ServerStore(openDb(file));
    expect(b.nextSeq()).toBeGreaterThan(s2);
    expect(b.nodeId()).toBe(node);
  });

  it('returns changes since a sequence number, tombstones included', () => {
    const s = fresh();
    s.putTask(record('a'), s.nextSeq());
    s.putTask(record('b', { dropped: true }), s.nextSeq());
    const all = s.changedSince(0, 1000);
    expect(all.tasks.map((t) => t.id).sort()).toEqual(['a', 'b']);
    expect(all.more).toBe(false);
    const seq = s.nextSeq();
    s.putTask(record('c', { date: '2026-12-02' }), seq);
    const later = s.changedSince(all.seq, 1000);
    expect(later.tasks.map((t) => t.id)).toEqual(['c']);
    expect(later.seq).toBe(seq);
    expect(s.tasksOfDate('2026-12-02').map((t) => t.id)).toEqual(['c']);
  });

  it('pages large change sets', () => {
    const s = fresh();
    for (const id of ['a', 'b', 'c']) s.putTask(record(id), s.nextSeq());
    const p1 = s.changedSince(0, 2);
    expect(p1.tasks).toHaveLength(2);
    expect(p1.more).toBe(true);
    const p2 = s.changedSince(p1.seq, 2);
    expect(p2.tasks.map((t) => t.id)).toEqual(['c']);
    expect(p2.more).toBe(false);
  });

  it('stores settings with defaults and tracks applied ops', () => {
    const s = fresh();
    expect(s.getSettings().values).toEqual(DEFAULT_SETTINGS);
    expect(s.changedSince(0, 10).settings?.values).toEqual(DEFAULT_SETTINGS);
    expect(s.changedSince(5, 10).settings).toBeUndefined();
    s.putSettings({ values: { ...DEFAULT_SETTINGS, snap: 30 }, clocks: { snap: 'x' } }, s.nextSeq());
    expect(s.getSettings().values.snap).toBe(30);
    expect(s.changedSince(0, 10).settings?.values.snap).toBe(30);
    expect(s.wasApplied('op1')).toBe(false);
    s.markApplied('op1');
    expect(s.wasApplied('op1')).toBe(true);
  });
});
