const CACHE = 'tidekeeper-tk-prime18';
const ASSETS = [
  './',
  'index.html',
  'game.html?v=tk-prime18',
  'meta.js?v=tk-prime18',
  'crazygames-sdk.js?v=tk-prime18',
  'sim.js?v=tk-prime18',
  'levels.js?v=tk-prime18',
  'sail.js?v=tk-prime18',
  'loop.js?v=tk-prime18',
  'armada.js?v=tk-prime18',
  'scene.js?v=tk-prime18',
  'main.js?v=tk-prime18',
  'vendor/three.module.min.js?v=tk-prime18',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
  'apple-touch-icon.png',
  '../../styles.css?v=play-fill',
  '../../favicon.svg'
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith('tidekeeper-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const req = e.request;
  const isHtml = req.mode === 'navigate' || req.destination === 'document' || /\.html(\?|$)/.test(req.url);
  if (isHtml) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }
  e.respondWith(
    caches.match(req).then((r) => r || fetch(req).then((res) => {
      if (res && res.status === 200 && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    }))
  );
});