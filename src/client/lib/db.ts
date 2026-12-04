import Dexie, { type Table } from 'dexie';
import { applyOp, applySettingsOp, newSettingsRecord } from '../../shared/merge.ts';
import type { Op, SettingsRecord, TaskRecord } from '../../shared/types.ts';

export interface OutboxRow {
  seq?: number;
  op: Op;
}
export interface SettingsRow extends SettingsRecord {
  id: 1;
}
export interface MetaRow {
  key: string;
  value: string | number;
}

/** Local replica of everything the user has (IndexedDB). */
export class TimeblyDB extends Dexie {
  tasks!: Table<TaskRecord, string>;
  settings!: Table<SettingsRow, number>;
  outbox!: Table<OutboxRow, number>;
  meta!: Table<MetaRow, string>;

  constructor(name = 'timebly') {
    super(name);
    this.version(1).stores({ tasks: 'id, date', settings: 'id', outbox: '++seq', meta: 'key' });
  }

  async getMeta<T extends string | number>(key: string): Promise<T | undefined> {
    return (await this.meta.get(key))?.value as T | undefined;
  }

  setMeta(key: string, value: string | number): Promise<string> {
    return this.meta.put({ key, value });
  }

  async getSettings(): Promise<SettingsRecord> {
    const row = await this.settings.get(1);
    if (!row) return newSettingsRecord();
    const { id: _id, ...rec } = row;
    return { values: { ...newSettingsRecord().values, ...rec.values }, clocks: rec.clocks };
  }

  /** Applies ops to the replica and queues them for the server, atomically. */
  async applyLocal(ops: Op[]): Promise<void> {
    if (!ops.length) return;
    await this.transaction('rw', [this.tasks, this.settings, this.outbox, this.meta], async () => {
      for (const op of ops) {
        if (op.entity === 'task') {
          const next = applyOp(await this.tasks.get(op.id), op);
          if (next) await this.tasks.put(next);
        } else {
          await this.settings.put({ id: 1, ...applySettingsOp(await this.getSettings(), op) });
        }
        await this.outbox.add({ op });
      }
      await this.setMeta('hlc', ops[ops.length - 1]!.hlc);
    });
  }
}
