import { describe, expect, it, vi } from 'vitest';
import type { ImportResult } from '../../shared/backup.ts';
import { importBackup, readBackupFile, type LoadedBackup } from './backup.ts';

const file = (body: unknown) => new Blob([typeof body === 'string' ? body : JSON.stringify(body)]);
const valid = {
  format: 'timebly-backup',
  version: 1,
  exportedAt: '2026-12-09T10:00:00.000Z',
  tasks: [{ dropped: false }, { dropped: true }, { dropped: false }],
  settings: { values: {}, clocks: {} },
};
const RESULT: ImportResult = { added: 2, updated: 0, skipped: 1, settings: 'unchanged', seq: 9, notices: [] };
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('readBackupFile', () => {
  it('loads a backup and counts its live tasks', async () => {
    const r = await readBackupFile(file(valid));
    expect(r).toEqual({
      ok: true,
      backup: { data: valid, tasks: 2, exportedAt: '2026-12-09T10:00:00.000Z' },
    });
  });

  it.each([
    ['date,title\n2026-12-01,Leer', 'not_json'],
    [{ tasks: [] }, 'not_backup'],
    [{ ...valid, version: 2 }, 'unsupported_version'],
    [{ ...valid, tasks: 'muchas' }, 'invalid'],
  ])('rejects %j as %s', async (body, error) => {
    expect(await readBackupFile(file(body))).toEqual({ ok: false, error });
  });
});

describe('importBackup', () => {
  const backup: LoadedBackup = { data: valid, tasks: 2, exportedAt: valid.exportedAt };

  it('syncs, posts the backup with the mode, and syncs again', async () => {
    const calls: string[] = [];
    const sync = vi.fn(() => {
      calls.push('sync');
      return Promise.resolve();
    });
    const fetch = vi.fn((_url: RequestInfo | URL, init?: RequestInit) => {
      calls.push('post');
      expect(JSON.parse(init!.body as string)).toEqual({ mode: 'skip', backup: valid });
      return Promise.resolve(json(200, RESULT));
    });
    const r = await importBackup(backup, 'skip', { fetch, sync });
    expect(r).toEqual({ ok: true, result: RESULT });
    expect(fetch).toHaveBeenCalledWith('/api/import', expect.objectContaining({ method: 'POST' }));
    expect(calls).toEqual(['sync', 'post', 'sync']);
  });

  it('maps server and network errors', async () => {
    const sync = async () => {};
    const reply = (res: Response | Error) =>
      importBackup(backup, 'merge', {
        sync,
        fetch: () => (res instanceof Error ? Promise.reject(res) : Promise.resolve(res)),
      });
    expect(await reply(json(400, { error: 'invalid' }))).toEqual({ ok: false, error: 'invalid' });
    expect(await reply(json(400, { error: 'unsupported_version' }))).toEqual({
      ok: false,
      error: 'unsupported_version',
    });
    expect(await reply(new Response('boom', { status: 500 }))).toEqual({ ok: false, error: 'failed' });
    expect(await reply(new TypeError('Failed to fetch'))).toEqual({ ok: false, error: 'offline' });
  });
});
