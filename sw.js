const CACHE_NAME = 'statufl-pwa-v2';
const APP_SHELL = [
  './',
  './index.html',
  './admin.html',
  './manifest.json',
  './admin-manifest.json'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  if (req.mode === 'navigate') {
    const isAdminPage = url.pathname.endsWith('/admin.html') || url.pathname.endsWith('/admin');
    const fallbackUrl = isAdminPage ? './admin.html' : './index.html';
    event.respondWith(
      fetch(req)
        .then(res => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then(cached => cached || caches.match(fallbackUrl)))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(cached => cached || fetch(req))
  );
});

self.addEventListener('push', event => {
  let payload = { title: 'STATUFL', body: 'Kemas kini status unit baharu.' };
  try {
    if (event.data) payload = { ...payload, ...event.data.json() };
  } catch (e) {
    if (event.data) payload.body = event.data.text();
  }

  event.waitUntil((async () => {
    const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clientsList) {
      client.postMessage({ type: 'STATUFL_PUSH_RECEIVED', payload });
    }
    await self.registration.showNotification(payload.title, {
      body: payload.body,
      tag: payload.tag || 'statufl-push-' + Date.now(),
      silent: false,
      renotify: true,
      requireInteraction: true,
      vibrate: [200, 100, 200, 100, 400]
    });
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clientsList) {
      if ('focus' in client) return client.focus();
    }
    if (self.clients.openWindow) return self.clients.openWindow('./index.html');
  })());
});

self.addEventListener('pushsubscriptionchange', event => {
  event.waitUntil((async () => {
    const sub = await self.registration.pushManager.subscribe(event.oldSubscription.options).catch(() => null);
    if (!sub) return;
    const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clientsList) {
      client.postMessage({ type: 'STATUFL_PUSH_RESUBSCRIBED', subscription: sub.toJSON() });
    }
  })());
});
