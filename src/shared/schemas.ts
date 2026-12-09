import { z } from 'zod';
import { BACKUP_FORMAT, BACKUP_VERSION } from './backup.ts';
import { DEFAULT_SETTINGS, PALETTE, TASK_FIELDS, type Settings, type SettingsKey } from './types.ts';

export const zDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => {
    const d = new Date(`${s}T12:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, 'Invalid date');
export const zTitle = z.string().trim().min(1).max(200);
export const zStartMin = z.number().int().min(0).max(1439).nullable();
export const zLengthMin = z.number().int().min(15).max(600).multipleOf(5);
export const zColor = z.enum(PALETTE);
export const zHlc = z.string().regex(/^[0-9a-z]{9}:[0-9a-z]{4}:[A-Za-z0-9_-]{1,64}$/);
export const zId = z.uuid();

const taskShape = {
  date: zDate,
  title: zTitle,
  startMin: zStartMin,
  lengthMin: zLengthMin,
  color: zColor,
  done: z.boolean(),
  top: z.boolean(),
  carried: z.boolean(),
  carriedFrom: zDate.nullable(),
  dropped: z.boolean(),
  createdAt: z.iso.datetime(),
};

export const zTaskFields = z
  .object(taskShape)
  .partial()
  .strict()
  .refine((f) => Object.keys(f).length > 0, 'Empty fields');

const settingsShape = {
  dayStartHour: z.number().int().min(0).max(18),
  dayEndHour: z.number().int().min(6).max(24),
  defaultDuration: zLengthMin,
  snap: z.union([z.literal(5), z.literal(15), z.literal(30)]),
  reviewReminder: z.boolean(),
  reviewHour: z.number().int().min(0).max(23),
  notifyBoxStart: z.boolean(),
  theme: z.enum(['dark', 'light']),
};

export const zSettingsFields = z
  .object(settingsShape)
  .partial()
  .strict()
  .refine((f) => Object.keys(f).length > 0, 'Empty fields');

export const zTaskOp = z.object({
  opId: zId,
  hlc: zHlc,
  entity: z.literal('task'),
  id: zId,
  fields: zTaskFields,
});
export const zSettingsOp = z.object({
  opId: zId,
  hlc: zHlc,
  entity: z.literal('settings'),
  fields: zSettingsFields,
});
export const zOp = z.discriminatedUnion('entity', [zTaskOp, zSettingsOp]);
export const zPush = z.object({
  clientId: z.string().min(1).max(64),
  ops: z.array(zOp).min(1).max(500),
});
/** A stored task as it appears in a backup: every field plus the clock of its last write. */
export const zTaskRecord = z
  .object({ id: zId, ...taskShape, clocks: z.partialRecord(z.enum(TASK_FIELDS), zHlc) })
  .strict();
/** Settings in a backup. Keys may be missing (older backups); they keep the current value. */
export const zSettingsRecord = z
  .object({
    values: z.object(settingsShape).partial().strict(),
    clocks: z.partialRecord(z.enum(Object.keys(DEFAULT_SETTINGS) as [SettingsKey, ...SettingsKey[]]), zHlc),
  })
  .strict();
export const zBackup = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(BACKUP_VERSION),
  exportedAt: z.iso.datetime(),
  tasks: z.array(zTaskRecord).max(100_000),
  settings: zSettingsRecord,
});
export const zImport = z.object({
  mode: z.enum(['merge', 'skip']),
  backup: z.unknown(),
});
export const zPullQuery = z.object({ since: z.coerce.number().int().min(0) });

/** Rules that span several settings keys, checked on the merged result. */
export const validSettings = (s: Settings): boolean =>
  s.dayEndHour - s.dayStartHour >= 6 && s.dayStartHour >= 0 && s.dayEndHour <= 24;
