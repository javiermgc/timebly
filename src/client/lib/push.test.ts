// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { disablePush, enablePush, pushSupported } from './push.ts';

function install(opts: { permission?: NotificationPermission; existing?: boolean; ok?: boolean } = {}) {
  const sub = {
    endpoint: 'https://push.example/1',
    toJSON: () => ({ endpoint: 'https://push.example/1' }),
    unsubscribe: vi.fn(() => Promise.resolve(true)),
  };
  const pushManager = {
    getSubscription: vi.fn(() => Promise.resolve(opts.existing ? sub : null)),
    subscribe: vi.fn((_opts: PushSubscriptionOptionsInit) => Promise.resolve(sub)),
  };
  const reg = { pushManager };
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: { ready: Promise.resolve(reg), getRegistration: () => Promise.resolve(reg) },
  });
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal('Notification', {
    requestPermission: vi.fn(() => Promise.resolve(opts.permission ?? 'granted')),
  });
  const fetchMock = vi.fn((url: string) =>
    Promise.resolve(
      url === '/api/push/key'
        ? Response.json({ publicKey: 'BEl6-_w' })
        : new Response(null, { status: opts.ok === false ? 500 : 204 }),
    ),
  );
  vi.stubGlobal('fetch', fetchMock);
  return { sub, pushManager, fetchMock };
}

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'serviceWorker');
});

describe('push', () => {
  it('is unsupported without a service worker or the Push API', async () => {
    expect(pushSupported()).toBe(false);
    expect(await enablePush()).toBe('unsupported');
    await expect(disablePush()).resolves.toBeUndefined();
  });

  it('subscribes with the server key and registers the subscription', async () => {
    const { pushManager, fetchMock } = install();
    expect(await enablePush()).toBe('on');
    const key = pushManager.subscribe.mock.calls[0]![0] as { applicationServerKey: Uint8Array };
    expect([...key.applicationServerKey]).toEqual([4, 73, 122, 251, 252]);
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/push/subscription',
      expect.objectContaining({ method: 'PUT' }),
    );
  });

  it('reuses an existing subscription', async () => {
    const { pushManager } = install({ existing: true });
    expect(await enablePush()).toBe('on');
    expect(pushManager.subscribe).not.toHaveBeenCalled();
  });

  it('reports a refused permission, a server error and a failure', async () => {
    install({ permission: 'denied' });
    expect(await enablePush()).toBe('denied');
    install({ ok: false });
    expect(await enablePush()).toBe('error');
    const { pushManager } = install();
    pushManager.getSubscription.mockRejectedValueOnce(new Error('boom'));
    expect(await enablePush()).toBe('error');
  });

  it('unsubscribes this device', async () => {
    const { sub, fetchMock } = install({ existing: true });
    await disablePush();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/push/subscription',
      expect.objectContaining({ method: 'DELETE' }),
    );
    expect(sub.unsubscribe).toHaveBeenCalled();
  });

  it('does nothing without a subscription and swallows network errors', async () => {
    const { fetchMock } = install();
    await disablePush();
    expect(fetchMock).not.toHaveBeenCalled();
    install({ existing: true }).fetchMock.mockRejectedValueOnce(new Error('offline'));
    await expect(disablePush()).resolves.toBeUndefined();
  });
});
