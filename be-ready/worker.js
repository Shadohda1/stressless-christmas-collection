// The loopback server prepends the content version and public asset paths.
const prefix = 'be-ready-shell-';
const name = prefix + build.version;
const reader = ['/reader-core.js','/reader-core.wasm','/reader-worker.js','/eng.traineddata'];
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache=await caches.open(name);
    await cache.addAll(build.paths.filter(path=>!reader.includes(path)));
    // A missing language file or insufficient room for recognition must
    // never prevent offline planning, manual entry or the Arrival Card.
    try { await cache.addAll(reader); } catch { /* Retry on use. */ }
  })());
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
    if (cached) return cached;
    const response=await fetch(event.request);
    if (reader.includes(path) && !url.search && response.ok && !response.redirected) {
      try { await (await caches.open(name)).put(path,response.clone()); } catch { /* Low storage. */ }
    }
    return response;
  })());
});
