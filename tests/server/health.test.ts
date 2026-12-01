import { describe, expect, it } from 'vitest';
import { buildApp } from '../../src/server/app.ts';
import { openDb } from '../../src/server/db.ts';

describe('health', () => {
  it('GET /healthz returns ok', async () => {
    const app = buildApp({ db: openDb(':memory:') });
    const res = await app.inject({ method: 'GET', url: '/healthz' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true });
    await app.close();
  });
});
