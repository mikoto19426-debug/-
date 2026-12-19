/* monee. ウェブサイト版：オフラインでも開けるようにする（PWA）。
   画面のファイルは端末に保存して先に使う。新しい版を公開すると名前（VERSION）が変わり、古い保存は消える。
   記録の読み書き（Firebase）には手を出さない（Firebase 自身がオフラインに対応している）。 */
const VERSION = 'monee-__VERSION__';
const FILES = __FILES__;
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('monee-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    // 画面のファイル：保存した物を先に出す。なければネットから
    e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).catch(() => caches.match('index.html'))));
  } else if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    // 文字の形：一度読んだら端末に保存して、オフラインでも同じ見た目に
    e.respondWith(caches.open(VERSION + '-fonts').then(async (c) => { const hit = await c.match(req); if (hit) return hit; const res = await fetch(req); if (res.ok) c.put(req, res.clone()); return res; }));
  }
});
