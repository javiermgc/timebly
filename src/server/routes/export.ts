import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { BACKUP_FORMAT, BACKUP_VERSION, backupHeaderError, type Backup } from '../../shared/backup.ts';
import { zBackup, zImport } from '../../shared/schemas.ts';
import { hm } from '../../shared/time.ts';
import type { EventHub } from '../events.ts';
import type { ServerStore } from '../store.ts';
import { applyImport } from '../sync.ts';

const cell = (v: string | number | boolean) => {
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Data export (CSV for spreadsheets, JSON full backup) and backup import. */
export const exportRoutes =
  (store: ServerStore, hub: EventHub, now: () => number): FastifyPluginAsyncZod =>
  async (app) => {
    app.get('/api/export.json', async (_req, reply) => {
      const at = new Date(now()).toISOString();
      const backup: Backup = {
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        exportedAt: at,
        tasks: store.allTasks(),
        settings: store.getSettings(),
      };
      return reply
        .header('Content-Type', 'application/json; charset=utf-8')
        .header('Content-Disposition', `attachment; filename="timebly-${at.slice(0, 10)}.json"`)
        .send(JSON.stringify(backup));
    });

    app.post(
      '/api/import',
      { bodyLimit: 50 * 1024 * 1024, schema: { body: zImport } },
      async (req, reply) => {
        const headerError = backupHeaderError(req.body.backup);
        if (headerError) return reply.code(400).send({ error: headerError });
        const parsed = zBackup.safeParse(req.body.backup);
        if (!parsed.success) {
          return reply.code(400).send({ error: 'invalid', issues: parsed.error.issues.slice(0, 20) });
        }
        const before = store.currentSeq();
        const result = applyImport(store, parsed.data as Backup, req.body.mode, now);
        if (result.seq !== before) hub.broadcast(result.seq);
        return result;
      },
    );

    app.get('/api/export.csv', async (_req, reply) => {
      const tasks = store
        .allTasks()
        .filter((t) => !t.dropped)
        .sort(
          (a, b) =>
            a.date.localeCompare(b.date) ||
            (a.startMin ?? 1e9) - (b.startMin ?? 1e9) ||
            a.createdAt.localeCompare(b.createdAt),
        );
      const lines = ['date,title,start,end,duration_min,done,top,carried'];
      for (const t of tasks) {
        const boxed = t.startMin != null;
        lines.push(
          [
            t.date,
            t.title,
            boxed ? hm(t.startMin!) : '',
            boxed ? hm(t.startMin! + t.lengthMin) : '',
            t.lengthMin,
            t.done,
            t.top,
            t.carried,
          ]
            .map(cell)
            .join(','),
        );
      }
      return reply
        .header('Content-Type', 'text/csv; charset=utf-8')
        .header('Content-Disposition', 'attachment; filename="timebly.csv"')
        .send(lines.join('\r\n') + '\r\n');
    });
  };
