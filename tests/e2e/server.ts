// Test server for Playwright: fresh temporary database, serves the production build.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildApp } from '../../src/server/app.ts';
import { openDb } from '../../src/server/db.ts';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'timebly-e2e-'));
const db = openDb(path.join(dir, 'timebly.db'));
const app = buildApp({ db, staticDir: path.resolve('dist/client') });
await app.listen({ port: Number(process.env.PORT ?? 8137), host: '127.0.0.1' });
