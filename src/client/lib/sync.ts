import { liveQuery, type Subscription } from 'dexie';
import { Hlc } from '../../shared/hlc.ts';
import { mergeRecord, mergeSettings } from '../../shared/merge.ts';
import type { Notice, Op, SettingsRecord, TaskRecord } from '../../shared/types.ts';
import type { TimeblyDB } from './db.ts';

export type SyncStatus = 'synced' | 'syncing' | 'offline' | 'error';

interface PushResult {
  seq: number;
  applied: string[];
  rejected: { opId: string; reason: string }[];
  notices: Notice[];
}
interface PullResult {
  seq: number;
  tasks: TaskRecord[];
  settings?: SettingsRecord;
  more: boolean;
}

export interface SyncDeps {
  db: TimeblyDB;
  fetch?: typeof fetch;
  EventSource?: typeof EventSource;
  now?: () => number;
  /** Base URL for the API, '' in the browser. */
  base?: string;
}

const BACKOFF_MS = [1000, 2000, 5000, 15000, 60000];
const PUSH_BATCH = 200;

class NetworkError extends Error {}

const randomId = () => Math.random().toString(36).slice(2, 10).padEnd(8, '0');

/** Pushes the outbox and pulls remote changes; one instance per tab, one leader per device. */
export class SyncEngine {
  status: SyncStatus = 'synced';
  pending = 0;
  hlc!: Hlc;
  clientId = '';

  private readonly db: TimeblyDB;
  private readonly fetchFn: typeof fetch;
  private readonly ES?: typeof EventSource;
  private readonly now: () => number;
  private readonly base: string;
  private ready?: Promise<void>;
  private running = false;
  private again = false;
  private failures = 0;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private debounceTimer?: ReturnType<typeof setTimeout>;
  private interval?: ReturnType<typeof setInterval>;
  private es?: EventSource;
  private outboxSub?: Subscription;
  private releaseLock?: () => void;
  private stopped = false;
  private leader = false;
  private readonly statusListeners = new Set<() => void>();
  private readonly noticeListeners = new Set<(n: Notice[]) => void>();

  constructor(deps: SyncDeps) {
    this.db = deps.db;
    this.fetchFn = deps.fetch ?? ((...a) => fetch(...a));
    this.ES = deps.EventSource ?? (typeof EventSource === 'undefined' ? undefined : EventSource);
    this.now = deps.now ?? Date.now;
    this.base = deps.base ?? '';
  }

  /** Loads the client id and clock. Safe to call many times. */
  init(): Promise<void> {
    this.ready ??= (async () => {
      let id = await this.db.getMeta<string>('clientId');
      if (!id) {
        id = randomId();
        await this.db.setMeta('clientId', id);
      }
      this.clientId = id;
      this.hlc = Hlc.restore(id, await this.db.getMeta<string>('hlc'), this.now);
      this.pending = await this.db.outbox.count();
    })();
    return this.ready;
  }

  /** Becomes the device's sync leader (one tab) and keeps syncing until `stop()`. */
  async start(): Promise<void> {
    await this.init();
    void navigator.storage?.persist?.().catch(() => undefined);
    const run = () =>
      new Promise<void>((resolve) => {
        this.releaseLock = resolve;
        this.lead();
      });
    if (typeof navigator !== 'undefined' && navigator.locks) {
      void navigator.locks.request('timebly-sync', run);
    } else void run();
  }

  private lead(): void {
    if (this.stopped) return;
    this.leader = true;
    this.outboxSub = liveQuery(() => this.db.outbox.count()).subscribe((n) => {
      this.pending = n;
      this.emit();
      if (n > 0) this.schedule();
    });
    if (this.ES) {
      this.es = new this.ES(`${this.base}/api/sync/events`);
      this.es.addEventListener('seq', (e) => {
        const { seq } = JSON.parse((e as MessageEvent<string>).data) as { seq: number };
        void this.db.getMeta<number>('lastSeq').then((last) => {
          if (seq > (last ?? 0)) this.schedule(0);
        });
      });
    }
    globalThis.addEventListener?.('online', this.onOnline);
    globalThis.addEventListener?.('visibilitychange', this.onVisible);
    this.interval = setInterval(() => this.schedule(0), 60_000);
    this.schedule(0);
  }

  private readonly onOnline = () => {
    this.failures = 0;
    this.schedule(0);
  };
  private readonly onVisible = () => {
    if (typeof document === 'undefined' || document.visibilityState === 'visible') this.schedule(0);
  };

  stop(): void {
    this.stopped = true;
    this.leader = false;
    clearTimeout(this.retryTimer);
    clearTimeout(this.debounceTimer);
    clearInterval(this.interval);
    this.es?.close();
    this.outboxSub?.unsubscribe();
    globalThis.removeEventListener?.('online', this.onOnline);
    globalThis.removeEventListener?.('visibilitychange', this.onVisible);
    this.releaseLock?.();
  }

  /** Asks for a sync soon (debounced). No-op in tabs that are not the leader. */
  schedule(delay = 300): void {
    if (!this.leader || this.stopped) return;
    clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => void this.syncNow(), delay);
  }

  /** Pushes everything queued, then pulls everything new. */
  async syncNow(): Promise<void> {
    await this.init();
    if (this.running) {
      this.again = true;
      return;
    }
    this.running = true;
    clearTimeout(this.retryTimer);
    try {
      do {
        this.again = false;
        this.setStatus('syncing');
        const resync = await this.push();
        await this.pull(resync);
      } while (this.again);
      this.failures = 0;
      this.pending = await this.db.outbox.count();
      this.setStatus('synced');
    } catch (err) {
      this.pending = await this.db.outbox.count();
      this.setStatus(err instanceof NetworkError ? 'offline' : 'error');
      if (!this.stopped && this.leader) {
        const delay = BACKOFF_MS[Math.min(this.failures, BACKOFF_MS.length - 1)]!;
        this.failures++;
        this.retryTimer = setTimeout(() => void this.syncNow(), delay);
      }
    } finally {
      this.running = false;
    }
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    let res: Response;
    try {
      res = await this.fetchFn(`${this.base}${path}`, init);
    } catch {
      throw new NetworkError('offline');
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  }

  /** Returns true when the server rejected something and a full resync is needed. */
  private async push(): Promise<boolean> {
    let resync = false;
    for (;;) {
      const rows = await this.db.outbox.orderBy('seq').limit(PUSH_BATCH).toArray();
      if (!rows.length) return resync;
      const ops: Op[] = rows.map((r) => r.op);
      const result = await this.request<PushResult>('/api/sync/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId: this.clientId, ops }),
      });
      await this.db.outbox.bulkDelete(rows.map((r) => r.seq!));
      if (result.rejected.length) resync = true;
      if (result.notices.length) for (const l of this.noticeListeners) l(result.notices);
    }
  }

  private async pull(full: boolean): Promise<void> {
    let since = full ? 0 : ((await this.db.getMeta<number>('lastSeq')) ?? 0);
    for (;;) {
      const page = await this.request<PullResult>(`/api/sync/pull?since=${since}`);
      await this.db.transaction(
        'rw',
        [this.db.tasks, this.db.settings, this.db.meta, this.db.outbox],
        async () => {
          const pendingIds = full
            ? new Set(
                (await this.db.outbox.toArray()).flatMap((r) => (r.op.entity === 'task' ? [r.op.id] : [])),
              )
            : new Set<string>();
          for (const remote of page.tasks) {
            for (const c of Object.values(remote.clocks)) if (c) this.hlc.receive(c);
            const local = await this.db.tasks.get(remote.id);
            const next = local && !(full && !pendingIds.has(remote.id)) ? mergeRecord(local, remote) : remote;
            await this.db.tasks.put(next);
          }
          if (page.settings) {
            for (const c of Object.values(page.settings.clocks)) if (c) this.hlc.receive(c);
            const local = await this.db.getSettings();
            await this.db.settings.put({
              id: 1,
              ...(full ? page.settings : mergeSettings(local, page.settings)),
            });
          }
          await this.db.setMeta('lastSeq', page.seq);
          await this.db.setMeta('hlc', this.hlc.current());
        },
      );
      since = page.seq;
      if (!page.more) return;
    }
  }

  /** Next clock for a local write. */
  tick(): string {
    return this.hlc.tick();
  }

  onNotices(cb: (n: Notice[]) => void): () => void {
    this.noticeListeners.add(cb);
    return () => this.noticeListeners.delete(cb);
  }

  subscribe(cb: () => void): () => void {
    this.statusListeners.add(cb);
    return () => this.statusListeners.delete(cb);
  }

  private setStatus(s: SyncStatus): void {
    this.status = s;
    this.emit();
  }

  private emit(): void {
    for (const l of this.statusListeners) l();
  }
}
