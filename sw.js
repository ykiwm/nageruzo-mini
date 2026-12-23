// ネットが無くても開けるように、ページの部品を端末に控えておく係
const CACHE = 'nageruzo-mini-10';   // index.html を変えたら数字を上げる
const FILES = ['./', 'style.css', 'app.js', 'lib.js', 'mats.js', 'manifest.webmanifest', 'icon-192.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  // 同じ置き場所の別のページの控えには触らない
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('nageruzo-mini-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const page = request.mode === 'navigate';
    // 共有で届いた題名やURLは、置き場所のサーバーへ送らず控えから開く
    if (page && url.search) {
      const hit = await cache.match('./');
      if (hit) return hit;
    }
    try {
      const res = await fetch(page ? url.href : request, { cache: 'no-cache' });
      if (res.ok && !url.search) await cache.put(page ? './' : request, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(page ? './' : request);
      if (hit) return hit;
      throw err;
    }
  })());
});
