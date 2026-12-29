// Makes the app start offline. Own files: network first (updates show at once), cache if it is slow or gone.
// Firebase libraries: cached on first use. Login and data requests are never cached.
const CACHE = 'stoffstock-v2';
const SHELL = ['./', './index.html', './app.js', './core.js', './store.js', './sync.js', './measure.js',
  './firebase-config.js', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];

const ART = ['jersey', 'woven-cotton', 'jacquard', 'sweat', 'french-terry', 'denim', 'linen', 'viscose', 'fleece', 'wool', 'canvas', 'oilcloth', 'fabric', 'empty-stash', 'empty-bits']
  .map(n => `./art/${n}.jpg`);

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(async c => {
    await c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })));
    await Promise.allSettled(ART.map(u => c.add(u)));     // a missing picture must not stop the app
  }).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  // Other apps on the same web address have their own caches: only remove old ones of this app.
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('stoffstock-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (url.origin === location.origin) e.respondWith(url.pathname.includes('/art/') ? cacheFirst(req) : networkFirst(req, e));
  else if (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/')) e.respondWith(cacheFirst(req));
});
let slowUntil = 0;
async function networkFirst(req, event) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await cache.match('./index.html') : undefined);
  const network = fetch(req, { cache: 'no-cache' }).then(async res => { if (res.ok) await cache.put(req, res.clone()); return res; });
  if (!hit) return network;
  event.waitUntil(network.catch(() => {}));   // still refreshes the cache if it answers late
  // Weak signal: don't keep waiting when there is a saved copy, and don't wait again for the next files.
  if (Date.now() < slowUntil) return hit;
  let timer;
  const slow = new Promise(ok => timer = setTimeout(() => { slowUntil = Date.now() + 10000; ok(hit); }, 3000));
  return Promise.race([network.then(res => res.ok ? res : hit, () => hit).finally(() => clearTimeout(timer)), slow]);
}
async function cacheFirst(req) {
  const cache = await caches.open(CACHE), hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}
