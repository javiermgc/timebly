import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/server/app.ts';
import { openDb } from '../../src/server/db.ts';

let app: FastifyInstance;
beforeAll(() => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-static-'));
  fs.mkdirSync(path.join(dir, 'assets'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>Timebly</title>');
  fs.writeFileSync(path.join(dir, 'assets', 'a-123.js'), 'console.log(1)');
  fs.writeFileSync(path.join(dir, 'sw.js'), 'self.x=1');
  app = buildApp({ db: openDb(':memory:'), staticDir: dir });
});
afterAll(async () => app.close());

describe('static serving', () => {
  it('falls back to index.html for app routes', async () => {
    const res = await app.inject({ method: 'GET', url: '/some/route', headers: { accept: 'text/html' } });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('<title>Timebly</title>');
    expect(res.headers['cache-control']).toBe('no-cache');
  });

  it('serves the app shell at / without an HTML Accept header, but not for missing files', async () => {
    const res = await app.inject({ method: 'GET', url: '/?from=pwa', headers: { accept: '*/*' } });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('<title>Timebly</title>');
    const missing = await app.inject({
      method: 'GET',
      url: '/assets/missing.js',
      headers: { accept: '*/*' },
    });
    expect(missing.statusCode).toBe(404);
  });

  it('caches hashed assets forever', async () => {
    const res = await app.inject({ method: 'GET', url: '/assets/a-123.js' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
  });

  it('never caches the service worker', async () => {
    const res = await app.inject({ method: 'GET', url: '/sw.js' });
    expect(res.headers['cache-control']).toBe('no-cache');
  });

  it('returns JSON 404 for unknown API routes', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/nope', headers: { accept: 'text/html' } });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: 'not_found' });
  });
});
