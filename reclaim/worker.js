// The loopback server prepends the content version and public asset paths.
const prefix = 'reclaim-shell-';
const name = prefix + build.version;
self.addEventListener('install', event => {
  event.waitUntil(caches.open(name).then(cache => cache.addAll(build.paths)));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== name) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== 'GET') return;
  const path = url.pathname === '/' ? '/index.html' : url.pathname;
  if (!build.paths.includes(path)) return;
  event.respondWith((async () => {
    const cached = await caches.open(name).then(cache => cache.match(path)).catch(() => null);
    return cached || fetch(event.request);
  })());
});
