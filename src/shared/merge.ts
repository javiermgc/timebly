import {
  DEFAULT_SETTINGS,
  TASK_FIELDS,
  type SettingsKey,
  type SettingsOp,
  type SettingsRecord,
  type TaskField,
  type TaskFields,
  type TaskOp,
  type TaskRecord,
} from './types.ts';

const REQUIRED_ON_CREATE: TaskField[] = ['date', 'title', 'lengthMin', 'color', 'createdAt'];
const CREATE_DEFAULTS: Pick<TaskFields, 'startMin' | 'done' | 'top' | 'carried' | 'carriedFrom' | 'dropped'> =
  {
    startMin: null,
    done: false,
    top: false,
    carried: false,
    carriedFrom: null,
    dropped: false,
  };

const newer = (incoming: string, current: string | undefined) => current == null || incoming > current;

/**
 * Applies an op to a record with per-field last-writer-wins. Creates the record when the op carries
 * every required field; returns `undefined` for a patch to an unknown task.
 */
export function applyOp(rec: TaskRecord | undefined, op: TaskOp): TaskRecord | undefined {
  if (!rec) {
    if (REQUIRED_ON_CREATE.some((f) => op.fields[f] === undefined)) return undefined;
    const fields = { ...CREATE_DEFAULTS, ...op.fields } as TaskFields;
    const clocks = Object.fromEntries(TASK_FIELDS.map((f) => [f, op.hlc]));
    return { id: op.id, ...fields, clocks };
  }
  let out: TaskRecord | undefined;
  for (const f of Object.keys(op.fields) as TaskField[]) {
    if (op.fields[f] === undefined || !newer(op.hlc, rec.clocks[f])) continue;
    out ??= { ...rec, clocks: { ...rec.clocks } };
    (out as unknown as Record<string, unknown>)[f] = op.fields[f];
    out.clocks[f] = op.hlc;
  }
  return out ?? rec;
}

const pick = (va: unknown, ca: string | undefined, vb: unknown, cb: string | undefined) => {
  const a = ca ?? '';
  const b = cb ?? '';
  if (a !== b) return a > b ? { v: va, c: ca } : { v: vb, c: cb };
  // Same clock means the same write; fall back to a stable order just in case.
  return JSON.stringify(va) >= JSON.stringify(vb) ? { v: va, c: ca } : { v: vb, c: cb };
};

/** Field-wise merge by clock. Commutative, associative and idempotent. */
export function mergeRecord(a: TaskRecord, b: TaskRecord): TaskRecord {
  const out = { id: a.id, clocks: {} } as TaskRecord;
  for (const f of TASK_FIELDS) {
    const { v, c } = pick(a[f], a.clocks[f], b[f], b.clocks[f]);
    (out as unknown as Record<string, unknown>)[f] = v;
    if (c != null) out.clocks[f] = c;
  }
  return out;
}

export const newSettingsRecord = (): SettingsRecord => ({ values: { ...DEFAULT_SETTINGS }, clocks: {} });

export function applySettingsOp(rec: SettingsRecord, op: SettingsOp): SettingsRecord {
  let out: SettingsRecord | undefined;
  for (const k of Object.keys(op.fields) as SettingsKey[]) {
    if (op.fields[k] === undefined || !newer(op.hlc, rec.clocks[k])) continue;
    out ??= { values: { ...rec.values }, clocks: { ...rec.clocks } };
    (out.values as unknown as Record<string, unknown>)[k] = op.fields[k];
    out.clocks[k] = op.hlc;
  }
  return out ?? rec;
}

export function mergeSettings(a: SettingsRecord, b: SettingsRecord): SettingsRecord {
  const out: SettingsRecord = { values: { ...DEFAULT_SETTINGS }, clocks: {} };
  for (const k of Object.keys(DEFAULT_SETTINGS) as SettingsKey[]) {
    const { v, c } = pick(a.values[k], a.clocks[k], b.values[k], b.clocks[k]);
    (out.values as unknown as Record<string, unknown>)[k] = v;
    if (c != null) out.clocks[k] = c;
  }
  return out;
}
