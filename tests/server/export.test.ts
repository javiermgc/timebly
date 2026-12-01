import { describe, expect, it } from 'vitest';
import { buildApp } from '../../src/server/app.ts';
import { openDb } from '../../src/server/db.ts';
import { createOp, hlcAt, op, uuid } from '../../src/shared/test-utils.ts';

describe('CSV export', () => {
  it('exports live tasks with escaping', async () => {
    const app = buildApp({ db: openDb(':memory:') });
    const a = uuid();
    const dropped = uuid();
    const ops = [
      createOp(a, { title: 'Hola, "mundo"', startMin: 600, lengthMin: 90, top: true }, hlcAt(1)),
      createOp(uuid(), { title: 'Sin caja', date: '2026-11-30' }, hlcAt(1)),
      createOp(dropped, { title: 'Borrada' }, hlcAt(1)),
      op(dropped, { dropped: true }, hlcAt(2)),
    ];
    await app.inject({ method: 'POST', url: '/api/sync/push', payload: { clientId: 'c', ops } });
    const res = await app.inject({ method: 'GET', url: '/api/export.csv' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.headers['content-disposition']).toBe('attachment; filename="timebly.csv"');
    expect(res.body.split('\r\n')).toEqual([
      'date,title,start,end,duration_min,done,top,carried',
      '2026-11-30,Sin caja,,,30,false,false,false',
      '2026-12-01,"Hola, ""mundo""",10:00,11:30,90,false,true,false',
      '',
    ]);
    await app.close();
  });
});
