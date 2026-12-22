const CACHE = 'tidekeeper-tk-armada17';
const ASSETS = [
  './',
  'index.html',
  'game.html?v=tk-armada17',
  'sim.js?v=tk-armada17',
  'levels.js?v=tk-armada17',
  'sail.js?v=tk-armada17',
  'loop.js?v=tk-armada17',
  'armada.js?v=tk-armada17',
  'scene.js?v=tk-armada17',
  'main.js?v=tk-armada17',
  'vendor/three.module.min.js?v=tk-armada17',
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