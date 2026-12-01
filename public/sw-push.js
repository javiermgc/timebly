/* global self, URL */
/* Web Push handlers, imported into the generated service worker (vite-plugin-pwa → workbox.importScripts). */
self.addEventListener('push', (event) => {
  let data = { title: 'Timebly', body: '' };
  try {
    data = event.data ? event.data.json() : data;
  } catch {
    data = { title: 'Timebly', body: event.data ? event.data.text() : '' };
  }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      tag: data.tag,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      lang: 'es',
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      const win = wins.find((w) => new URL(w.url).origin === self.location.origin);
      return win ? win.focus() : self.clients.openWindow('/');
    }),
  );
});
