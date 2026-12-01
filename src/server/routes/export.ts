import type { FastifyPluginAsync } from 'fastify';
import { hm } from '../../shared/time.ts';
import type { ServerStore } from '../store.ts';

const cell = (v: string | number | boolean) => {
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const exportRoutes =
  (store: ServerStore): FastifyPluginAsync =>
  async (app) => {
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
