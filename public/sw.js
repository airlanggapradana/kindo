// The production build fingerprints the offline resources before publishing.
const CACHE = 'kindo-pwa-__PWA_REVISION__';
const OFFLINE = '/offline.html';
const resources = [OFFLINE, '/manifest.webmanifest', '/icons/kindo-192.png',
  '/icons/kindo-512.png', '/icons/kindo-maskable.png', '/icons/apple-touch-icon.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache =>
    cache.addAll(resources.map(path => new Request(path, { cache: 'reload' })))));
  // The new worker waits for open tabs to finish with the previous version.
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const stale = (await caches.keys()).filter(key => key !== CACHE &&
      (key.startsWith('kindo-pwa-') || key === 'kindo-static-v1' || key === 'kindo-media-v1'));
    await Promise.all(stale.map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function navigate(request) {
  try {
    return await fetch(request);
  } catch {
    return await caches.match(OFFLINE, { cacheName: CACHE }) || Response.error();
  }
}

async function publicAsset(request, illustration) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (illustration && response.status === 200 && !response.redirected &&
      response.headers.get('content-type')?.startsWith('image/') &&
      !/private|no-store/i.test(response.headers.get('cache-control') || '')) {
    try {
      await cache.put(request, response.clone());
    } catch {
      // Quota limits must not prevent displaying the image.
    }
  }
  return response;
}

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin ||
      url.pathname.startsWith('/api/') || url.pathname === '/api' ||
      url.pathname.startsWith('/__/') || request.headers.has('Authorization')) return;
  if (request.mode === 'navigate') {
    event.respondWith(navigate(request));
    return;
  }
  const illustration = /^\/illustrations\/kpsp\/q_\d+_\d+\.(png|jpg)$/.test(url.pathname);
  if (!url.search && (resources.includes(url.pathname) || illustration)) {
    event.respondWith(publicAsset(request, illustration));
  }
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    let target = new URL('/', self.location.origin);
    try {
      const requested = new URL(event.notification.data?.url || '/', target);
      if (requested.protocol === target.protocol && requested.origin === target.origin) target = requested;
    } catch { /* Fall back to the app home. */ }
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find(client => client.url === target.href);
    if (existing) await existing.focus();
    else await self.clients.openWindow(target.href);
  })());
});
