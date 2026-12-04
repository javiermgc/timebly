import * as webpush from 'web-push';
import { toTask } from '../shared/types.ts';
import { dueNotifications, localNow, type DueNotification } from './scheduler.ts';
import type { ServerStore } from './store.ts';

export interface PushSubscriptionJson {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** Sends one payload; resolves with the push service's HTTP status, or rejects with `{statusCode}`. */
export type Sender = (sub: PushSubscriptionJson, payload: string) => Promise<unknown>;

const SENT_RETENTION_MS = 3 * 86_400_000;

/** Web Push for box starts and the review reminder: VAPID keys, device subscriptions and the minute loop. */
export class PushService {
  readonly publicKey: string;
  private readonly send: Sender;
  private timer: ReturnType<typeof setInterval> | undefined;
  private readonly store: ServerStore;

  constructor(store: ServerStore, opts: { subject?: string; sender?: Sender } = {}) {
    this.store = store;
    let keys = store.meta('vapid');
    if (!keys) {
      keys = JSON.stringify(webpush.generateVAPIDKeys());
      store.setMeta('vapid', keys);
    }
    const { publicKey, privateKey } = JSON.parse(keys) as { publicKey: string; privateKey: string };
    this.publicKey = publicKey;
    const subject = opts.subject ?? 'mailto:timebly@users.noreply.github.com';
    this.send =
      opts.sender ??
      ((sub, payload) =>
        webpush.sendNotification(sub, payload, {
          vapidDetails: { subject, publicKey, privateKey },
          TTL: 600,
        }));
  }

  subscribe(sub: PushSubscriptionJson, tz: string, now = new Date()): void {
    this.store.db
      .prepare(
        `INSERT INTO push_subscriptions(endpoint, data, tz, created_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(endpoint) DO UPDATE SET data = excluded.data, tz = excluded.tz`,
      )
      .run(sub.endpoint, JSON.stringify(sub), tz, now.toISOString());
  }

  unsubscribe(endpoint: string): void {
    this.store.db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(endpoint);
  }

  subscriptions(): { sub: PushSubscriptionJson; tz: string }[] {
    return (
      this.store.db.prepare('SELECT data, tz FROM push_subscriptions').all() as { data: string; tz: string }[]
    ).map((r) => ({
      sub: JSON.parse(r.data) as PushSubscriptionJson,
      tz: r.tz,
    }));
  }

  /** Works out what is due for each subscribed time zone and sends it to every device in that zone. */
  async tick(now = new Date()): Promise<DueNotification[]> {
    const subs = this.subscriptions();
    if (!subs.length) return [];
    const settings = this.store.getSettings().values;
    const sent = new Set(
      (this.store.db.prepare('SELECT key FROM push_sent').all() as { key: string }[]).map((r) => r.key),
    );
    const all: DueNotification[] = [];
    for (const tz of new Set(subs.map((s) => s.tz))) {
      const { date } = localNow(now, tz);
      const tasks = this.store
        .tasksOfDate(date)
        .filter((r) => !r.dropped)
        .map(toTask);
      const due = dueNotifications(now, tz, tasks, settings, sent);
      for (const n of due) {
        sent.add(n.key);
        this.store.db
          .prepare('INSERT OR IGNORE INTO push_sent(key, sent_at) VALUES (?, ?)')
          .run(n.key, now.toISOString());
        const payload = JSON.stringify({ title: n.title, body: n.body, tag: n.key });
        await Promise.all(subs.filter((s) => s.tz === tz).map((s) => this.deliver(s.sub, payload)));
      }
      all.push(...due);
    }
    this.store.db
      .prepare('DELETE FROM push_sent WHERE sent_at < ?')
      .run(new Date(now.getTime() - SENT_RETENTION_MS).toISOString());
    return all;
  }

  private async deliver(sub: PushSubscriptionJson, payload: string): Promise<void> {
    try {
      await this.send(sub, payload);
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode;
      // Gone: the browser dropped the subscription.
      if (code === 404 || code === 410) this.unsubscribe(sub.endpoint);
    }
  }

  start(intervalMs = 30_000, log?: (err: unknown) => void): void {
    this.timer = setInterval(() => void this.tick().catch((e) => log?.(e)), intervalMs);
    this.timer.unref?.();
  }

  stop(): void {
    clearInterval(this.timer);
  }
}
