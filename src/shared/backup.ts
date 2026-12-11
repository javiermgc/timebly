import type { Notice, SettingsRecord, TaskRecord } from './types.ts';

/** Full Timebly backup (GET /api/export.json), the only format the import accepts. */
export const BACKUP_FORMAT = 'timebly-backup';
export const BACKUP_VERSION = 1;

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  /** Every task, discarded ones included, with its sync clocks. */
  tasks: TaskRecord[];
  settings: SettingsRecord;
}

/**
 * - `skip`: tasks whose id already exists stay as they are; only new ones are added.
 * - `merge`: tasks in both places are merged field by field, the most recent write winning (same rule as sync).
 */
export type ImportMode = 'merge' | 'skip';

export interface ImportResult {
  added: number;
  updated: number;
  skipped: number;
  settings: 'updated' | 'unchanged';
  seq: number;
  notices: Notice[];
}

export type BackupError = 'not_json' | 'not_backup' | 'unsupported_version' | 'invalid';

/** Cheap check of the envelope, so a wrong file gets a precise message before the full validation. */
export function backupHeaderError(data: unknown): BackupError | undefined {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return 'not_backup';
  const { format, version } = data as { format?: unknown; version?: unknown };
  if (format !== BACKUP_FORMAT) return 'not_backup';
  if (version !== BACKUP_VERSION) return 'unsupported_version';
  return undefined;
}
