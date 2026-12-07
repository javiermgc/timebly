// Builders shared by unit tests (not imported by production code).
import { Hlc } from './hlc.ts';
import { DEFAULT_SETTINGS, type TaskFields, type TaskOp, type TaskRecord } from './types.ts';

let n = 0;
export const uuid = (i = ++n): string => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
/** A clock at physical time `t` (ms) from node `node`. */
export const hlcAt = (t: number, node = 'n1', counter = 0): string => Hlc.format(t, counter, node);

export const createOp = (
  id: string,
  fields: Partial<TaskFields> & { title: string },
  hlc = hlcAt(1),
): TaskOp => ({
  opId: uuid(),
  hlc,
  entity: 'task',
  id,
  fields: {
    date: '2026-12-01',
    lengthMin: 30,
    color: 'coral',
    createdAt: '2026-12-01T08:00:00.000Z',
    ...fields,
  },
});

export const op = (id: string, fields: Partial<TaskFields>, hlc: string): TaskOp => ({
  opId: uuid(),
  hlc,
  entity: 'task',
  id,
  fields,
});

/** A full record whose every field was written at `clock` unless overridden in `clocks`. */
export const record = (
  id: string,
  fields: Partial<TaskFields> = {},
  clock = hlcAt(1),
  clocks: TaskRecord['clocks'] = {},
): TaskRecord => {
  const base: TaskFields = {
    date: '2026-12-01',
    title: id,
    startMin: null,
    lengthMin: 30,
    color: 'coral',
    done: false,
    top: false,
    carried: false,
    carriedFrom: null,
    dropped: false,
    createdAt: '2026-12-01T08:00:00.000Z',
    ...fields,
  };
  const all = Object.fromEntries(Object.keys(base).map((k) => [k, clock]));
  return { id, ...base, clocks: { ...all, ...clocks } };
};

export const settings = DEFAULT_SETTINGS;
