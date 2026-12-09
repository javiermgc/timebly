import {
  backupHeaderError,
  type BackupError,
  type ImportMode,
  type ImportResult,
} from '../../shared/backup.ts';

export type ImportError = BackupError | 'offline' | 'failed';

export interface LoadedBackup {
  data: unknown;
  /** Live (not discarded) tasks in the file. */
  tasks: number;
  exportedAt: string;
}

/** Reads a backup file and checks its envelope; the server does the full validation. */
export async function readBackupFile(
  file: Blob,
): Promise<{ ok: true; backup: LoadedBackup } | { ok: false; error: ImportError }> {
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    return { ok: false, error: 'not_json' };
  }
  const error = backupHeaderError(data);
  if (error) return { ok: false, error };
  const { tasks, exportedAt } = data as { tasks?: unknown; exportedAt?: unknown };
  if (!Array.isArray(tasks) || typeof exportedAt !== 'string') return { ok: false, error: 'invalid' };
  const live = tasks.filter((t) => !(t as { dropped?: unknown } | null)?.dropped).length;
  return { ok: true, backup: { data, tasks: live, exportedAt } };
}

export interface ImportDeps {
  fetch?: typeof fetch;
  /** Flushes local edits before the import and pulls its result after. */
  sync: () => Promise<void>;
}

/** Sends a loaded backup to the server, then syncs so this device shows the result right away. */
export async function importBackup(
  backup: LoadedBackup,
  mode: ImportMode,
  deps: ImportDeps,
): Promise<{ ok: true; result: ImportResult } | { ok: false; error: ImportError }> {
  const fetchFn = deps.fetch ?? ((...a) => fetch(...a));
  await deps.sync();
  let res: Response;
  try {
    res = await fetchFn('/api/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode, backup: backup.data }),
    });
  } catch {
    return { ok: false, error: 'offline' };
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    const known: ImportError[] = ['not_backup', 'unsupported_version', 'invalid'];
    return {
      ok: false,
      error: known.includes(body.error as ImportError) ? (body.error as ImportError) : 'failed',
    };
  }
  const result = (await res.json()) as ImportResult;
  await deps.sync();
  return { ok: true, result };
}
