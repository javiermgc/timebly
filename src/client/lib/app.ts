// Process-wide singletons: the local replica, the sync engine and the user actions.
import { createActions } from './actions.ts';
import { TimeblyDB } from './db.ts';
import { cue } from './feedback.ts';
import { SyncEngine } from './sync.ts';
import { showNotice } from './toast.ts';

export const db = new TimeblyDB();
export const engine = new SyncEngine({ db });
export const app = createActions({
  db,
  tick: () => engine.tick(),
  schedule: () => engine.schedule(),
  cue,
});

export async function startApp(): Promise<void> {
  await engine.init();
  engine.onNotices((notices) => {
    for (const n of notices) showNotice(n, (id) => app.restore(id));
  });
  await engine.start();
}
