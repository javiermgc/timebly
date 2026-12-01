import type { Db } from './db.ts';

/** Ordered schema migrations; index + 1 is the resulting `user_version`. */
export const MIGRATIONS: string[] = [
  `
  CREATE TABLE tasks (
    id   TEXT PRIMARY KEY,
    date TEXT NOT NULL,
    data TEXT NOT NULL,
    seq  INTEGER NOT NULL
  );
  CREATE INDEX tasks_seq ON tasks(seq);
  CREATE INDEX tasks_date ON tasks(date);
  CREATE TABLE settings (
    id   INTEGER PRIMARY KEY CHECK (id = 1),
    data TEXT NOT NULL,
    seq  INTEGER NOT NULL
  );
  CREATE TABLE applied_ops (
    op_id      TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL
  );
  CREATE TABLE meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  `,
  `
  CREATE TABLE push_subscriptions (
    endpoint   TEXT PRIMARY KEY,
    data       TEXT NOT NULL,
    tz         TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE push_sent (
    key     TEXT PRIMARY KEY,
    sent_at TEXT NOT NULL
  );
  `,
];

export function migrate(db: Db): void {
  const current = db.pragma('user_version', { simple: true }) as number;
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[v]!);
      db.pragma(`user_version = ${v + 1}`);
    })();
  }
}
