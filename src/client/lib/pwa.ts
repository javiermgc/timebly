import { registerSW } from 'virtual:pwa-register';
import { S } from './strings.ts';
import { showToast } from './toast.ts';

/** Registers the service worker; when a new version is waiting, offers to reload into it. */
export function startPwa(): void {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  const update = registerSW({
    onNeedRefresh() {
      showToast(S.updateReady, () => update(true), S.update);
    },
  });
  void navigator.storage?.persist?.();
}
