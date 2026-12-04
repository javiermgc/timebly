import { randomBytes } from 'node:crypto';
import type { Db } from './db.ts';
import { migrate } from './migrations.ts';
import { newSettingsRecord } from '../shared/merge.ts';
import type { SettingsRecord, TaskRecord } from '../shared/types.ts';

interface Row {
  id: string;
  data: string;
  seq: number;
}

const toRecord = (r: Row): TaskRecord => ({ id: r.id, ...(JSON.parse(r.data) as Omit<TaskRecord, 'id'>) });

/** All SQL for the sync server. */
export class ServerStore {
  readonly db: Db;

  constructor(db: Db) {
    this.db = db;
    migrate(db);
  }

  meta(key: string): string | undefined {
    return (this.db.prepare('SELECT value FROM meta WHERE key = ?').get(key) as { value: string } | undefined)
      ?.value;
  }

  setMeta(key: string, value: string): void {
    this.db
      .prepare(
        'INSERT INTO meta(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      )
      .run(key, value);
  }

  nodeId(): string {
    let id = this.meta('node_id');
    if (!id) {
      id = `s${randomBytes(4).toString('hex')}`;
      this.setMeta('node_id', id);
    }
    return id;
  }

  currentSeq(): number {
    return Number(this.meta('seq') ?? 0);
  }

  nextSeq(): number {
    const next = this.currentSeq() + 1;
    this.setMeta('seq', String(next));
    return next;
  }

  getTask(id: string): TaskRecord | undefined {
    const row = this.db.prepare('SELECT id, data, seq FROM tasks WHERE id = ?').get(id) as Row | undefined;
    return row && toRecord(row);
  }

  putTask(rec: TaskRecord, seq: number): void {
    const { id, ...data } = rec;
    this.db
      .prepare(
        `INSERT INTO tasks(id, date, data, seq) VALUES (?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET date = excluded.date, data = excluded.data, seq = excluded.seq`,
      )
      .run(id, rec.date, JSON.stringify(data), seq);
  }

  tasksOfDate(date: string): TaskRecord[] {
    return (this.db.prepare('SELECT id, data, seq FROM tasks WHERE date = ?').all(date) as Row[]).map(
      toRecord,
    );
  }

  allTasks(): TaskRecord[] {
    return (this.db.prepare('SELECT id, data, seq FROM tasks ORDER BY date').all() as Row[]).map(toRecord);
  }

  datesWithBoxes(): string[] {
    return (
      this.db
        .prepare(
          `SELECT DISTINCT date FROM tasks
           WHERE json_extract(data, '$.startMin') IS NOT NULL AND json_extract(data, '$.dropped') = 0`,
        )
        .all() as { date: string }[]
    ).map((r) => r.date);
  }

  changedSince(
    since: number,
    limit: number,
  ): { tasks: TaskRecord[]; settings?: SettingsRecord; seq: number; more: boolean } {
    const rows = this.db
      .prepare('SELECT id, data, seq FROM tasks WHERE seq > ? ORDER BY seq LIMIT ?')
      .all(since, limit + 1) as Row[];
    const more = rows.length > limit;
    const page = rows.slice(0, limit);
    const settingsRow = this.db.prepare('SELECT data, seq FROM settings WHERE id = 1').get() as
      { data: string; seq: number } | undefined;
    const seq = more ? page[page.length - 1]!.seq : this.currentSeq();
    const settings =
      since === 0
        ? this.getSettings()
        : settingsRow && settingsRow.seq > since
          ? this.getSettings()
          : undefined;
    return { tasks: page.map(toRecord), ...(settings ? { settings } : {}), seq, more };
  }

  getSettings(): SettingsRecord {
    const row = this.db.prepare('SELECT data FROM settings WHERE id = 1').get() as
      { data: string } | undefined;
    if (!row) return newSettingsRecord();
    const stored = JSON.parse(row.data) as SettingsRecord;
    return { values: { ...newSettingsRecord().values, ...stored.values }, clocks: stored.clocks };
  }

  putSettings(rec: SettingsRecord, seq: number): void {
    this.db
      .prepare(
        `INSERT INTO settings(id, data, seq) VALUES (1, ?, ?)
         ON CONFLICT(id) DO UPDATE SET data = excluded.data, seq = excluded.seq`,
      )
      .run(JSON.stringify(rec), seq);
  }

  wasApplied(opId: string): boolean {
    return this.db.prepare('SELECT 1 FROM applied_ops WHERE op_id = ?').get(opId) != null;
  }

  markApplied(opId: string): void {
    this.db
      .prepare('INSERT OR IGNORE INTO applied_ops(op_id, applied_at) VALUES (?, ?)')
      .run(opId, new Date().toISOString());
  }

  transaction<T>(fn: () => T): T {
    return this.db.transaction(fn)();
  }

  close(): void {
    this.db.close();
  }
}
