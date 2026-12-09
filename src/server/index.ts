import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { buildApp } from './app.ts';
import { openDb } from './db.ts';
import { resolvePort } from './port.ts';

const env = process.env;
const port = resolvePort(env);
const host = env.HOST ?? '0.0.0.0';
const defaultStatic = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../dist/client');
const staticDir = env.STATIC_DIR ?? defaultStatic;

const db = openDb(env.DATABASE_PATH ?? './data/timebly.db');
const app = buildApp({
  db,
  staticDir: fs.existsSync(staticDir) ? staticDir : undefined,
  logger: { level: env.LOG_LEVEL ?? 'info' },
  trustProxy: (env.TRUST_PROXY ?? 'true') !== 'false',
  push: { subject: env.VAPID_SUBJECT, schedule: true },
});

let closing = false;
const shutdown = async (signal: string) => {
  if (closing) return;
  closing = true;
  app.log.info({ signal }, 'shutting down');
  await app.close();
  db.close();
  process.exit(0);
};
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

await app.listen({ port, host });
