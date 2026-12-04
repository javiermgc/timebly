import { randomUUID } from 'node:crypto';
import type { APIRequestContext, Page } from '@playwright/test';
import { Hlc } from '../../src/shared/hlc.ts';
import type { Color, TaskFields } from '../../src/shared/types.ts';

export const TODAY = '2026-12-01';
/** 10:20 on Tuesday 1 December 2026, Madrid time. */
export const NOW = new Date('2026-12-01T10:20:00+01:00');

export interface SeedTask extends Partial<TaskFields> {
  title: string;
}

let counter = 0;
const hlc = new Hlc('seed', () => NOW.getTime() - 3_600_000);

/** Resets the server and pushes tasks through the sync API. Returns their ids by title. */
export async function seed(request: APIRequestContext, tasks: SeedTask[]): Promise<Record<string, string>> {
  await request.post('/__test/reset');
  const ids: Record<string, string> = {};
  const colors: Color[] = ['coral', 'sky', 'sage', 'sand', 'lilac'];
  const ops = tasks.map((t, i) => {
    const id = randomUUID();
    ids[t.title] = id;
    return {
      opId: randomUUID(),
      hlc: hlc.tick(),
      entity: 'task',
      id,
      fields: {
        date: TODAY,
        lengthMin: 30,
        color: colors[(counter + i) % 5],
        createdAt: new Date(NOW.getTime() - 86_400_000 + i * 1000).toISOString(),
        ...t,
      },
    };
  });
  counter += tasks.length;
  if (ops.length) {
    const res = await request.post('/api/sync/push', { data: { clientId: 'seed', ops } });
    if (!res.ok()) throw new Error(`seed failed: ${res.status()} ${await res.text()}`);
  }
  return ids;
}

/** Mockup-like day used by several tests. */
export const MOCK_DAY: SeedTask[] = [
  { title: 'Rutina de mañana', startMin: 420, lengthMin: 30, color: 'sage', done: true },
  {
    title: 'Propuesta para el cliente Lumen',
    startMin: 480,
    lengthMin: 90,
    color: 'coral',
    done: true,
    top: true,
  },
  { title: 'Revisión de diseño con el equipo', startMin: 600, lengthMin: 60, color: 'sky' },
  { title: 'Escribir el post del blog', startMin: 660, lengthMin: 60, color: 'lilac', top: true },
  { title: 'Comer sin pantallas', startMin: 810, lengthMin: 60, color: 'sand' },
  { title: 'Facturas de noviembre', startMin: 900, lengthMin: 90, color: 'coral', top: true },
  { title: 'Llamar al dentista', startMin: 1020, lengthMin: 30, color: 'sky', carried: true },
  { title: 'Gimnasio', startMin: 1140, lengthMin: 60, color: 'sage' },
  { title: 'Comprar el regalo de Lucía', color: 'lilac' },
  { title: 'Renovar el dominio web', color: 'sky' },
  { title: 'Leer 20 páginas', color: 'sand' },
  { title: 'Ordenar el escritorio', color: 'sage' },
];

/** Freezes the clock at NOW (timers keep running) and opens the app. */
export async function open(page: Page, at: Date = NOW): Promise<void> {
  await page.clock.install({ time: at });
  await page.clock.pauseAt(at);
  await page.clock.resume();
  await page.goto('/');
}
