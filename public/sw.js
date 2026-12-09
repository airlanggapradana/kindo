const STATIC_CACHE = 'kindo-static-v1';
const MEDIA_CACHE = 'kindo-media-v1';
const PRECACHE_URLS = ['/', '/panduan', '/manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => undefined))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== STATIC_CACHE && k !== MEDIA_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Never intercept API calls or Firebase/Google Cloud network endpoints
  if (
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/__/')
  ) {
    return;
  }

  // Cache-first for local KPSP illustrations and immutable Vite assets
  if (
    url.pathname.startsWith('/illustrations/kpsp/') ||
    url.pathname.startsWith('/assets/')
  ) {
    event.respondWith(
      caches.open(MEDIA_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        const fresh = await fetch(req);
        if (fresh && fresh.ok) {
          cache.put(req, fresh.clone()).catch(() => {});
        }
        return fresh;
      }),
    );
    return;
  }

  // Network-first for HTML navigations with offline fallback to cached shell
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            caches.open(STATIC_CACHE).then((c) => c.put(req, res.clone())).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(STATIC_CACHE);
          return (
            (await cache.match(req)) ||
            (await cache.match('/')) ||
            new Response(
              '<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>KINDO Offline</title><style>body{font-family:system-ui,sans-serif;background:#f8fafc;color:#0f172a;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;text-align:center}.card{background:#fff;border:1px solid #e2e8f0;border-radius:20px;padding:28px;max-width:420px;box-shadow:0 8px 24px rgba(15,23,42,.08)}h1{color:#0f766e;margin:0 0 8px;font-size:20px}p{font-size:14px;color:#475569;line-height:1.6}</style></head><body><div class="card"><h1>KINDO Sedang Offline</h1><p>Koneksi internet terputus. Data yang tersimpan lokal tetap aman dan akan tersinkronisasi otomatis saat Anda kembali online.</p></div></body></html>',
              { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
            )
          );
        }),
    );
    return;
  }
});

// Handle notification click events cleanly
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
      return undefined;
    }),
  );
});
