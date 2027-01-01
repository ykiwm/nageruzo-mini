// ネットが無くても開けるように、ページの部品を端末に控えておく係
const CACHE = 'nageruzo-mini-16';   // index.html を変えたら数字を上げる
const FILES = ['./', 'style.css', 'app.js', 'lib.js', 'mats.js', 'open.html', 'open.js', 'manifest.webmanifest', 'icon-192.png'];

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

// 「共有」で届いた画像や動画を、どのカードに入れるか決まるまで置いておく所（app.js が取り出す）
const INBOX = 'nageruzo-inbox';
// 「共有」の受け取り口。画像は置いておき、題名とURLは今まで通り ?title=… の形で画面へ渡す
async function receive(request) {
  const q = new URLSearchParams();
  try {
    const form = await request.formData();
    const files = form.getAll('files').filter(f => typeof f !== 'string' && f.size);
    const words = ['title', 'text', 'url'].map(k => [k, form.get(k)]).filter(([, v]) => typeof v === 'string' && v);
    // 画像に付いてくる文章は、ファイル名だけのことが多い。URLがあるときだけカードにする
    if (!files.length || words.some(([, v]) => /https?:\/\//.test(v))) words.forEach(([k, v]) => q.set(k, v));
    const box = await caches.open(INBOX), now = Date.now();
    for (const [i, f] of files.entries()) {
      await box.put(`inbox/${now}-${String(i).padStart(3, '0')}`, new Response(f, {
        headers: { 'Content-Type': f.type || 'application/octet-stream', 'X-Name': encodeURIComponent(f.name || '') }
      }));
    }
  } catch { q.set('inbox', 'ng'); }
  const to = new URL('./', location.href);
  to.search = q;
  return Response.redirect(to.href, 303);
}

self.addEventListener('fetch', e => {
  const { request } = e, url = new URL(request.url);
  if (request.method === 'POST' && request.mode === 'navigate' && url.origin === location.origin) return e.respondWith(receive(request));
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const page = request.mode === 'navigate';
    // 初めの画面だけを './' にしまう。中継ページやスクリプトを開いたときに、初めの画面の控えを上書きしない
    const key = !page ? request : /\/(index\.html)?$/.test(url.pathname) ? './' : url.pathname;
    // 共有で届いた題名やURLは、置き場所のサーバーへ送らず控えから開く
    if (page && url.search) {
      const hit = await cache.match('./');
      if (hit) return hit;
    }
    try {
      const res = await fetch(page ? url.href : request, { cache: 'no-cache' });
      if (res.ok && !url.search) await cache.put(key, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(key);
      if (hit) return hit;
      throw err;
    }
  })());
});
