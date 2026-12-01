import { buildApp } from './app.ts';
import { openDb } from './db.ts';

const port = Number(process.env.PORT ?? 8080);
const host = process.env.HOST ?? '0.0.0.0';
const db = openDb(process.env.DATABASE_PATH ?? './data/timebly.db');
const app = buildApp({ db, logger: { level: process.env.LOG_LEVEL ?? 'info' } });

await app.listen({ port, host });
