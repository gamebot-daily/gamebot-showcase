const CACHE = 'shear-v1';
const ASSETS = [
  './',
  './?v=shear-v1',
  'index.html',
  'index.html?v=shear-v1',
  'manifest.webmanifest',
  'manifest.webmanifest?v=shear-v1',
  'sim.js',
  'sim.js?v=shear-v1',
  'audio.js',
  'audio.js?v=shear-v1',
  'render.js',
  'render.js?v=shear-v1',
  'main.js',
  'main.js?v=shear-v1',
  'icon.svg',
  'icon.svg?v=shear-v1',
  'icon-192.png',
  'icon-192.png?v=shear-v1',
  'icon-512.png',
  'icon-512.png?v=shear-v1',
  'icon-maskable-512.png',
  'icon-maskable-512.png?v=shear-v1',
  'apple-touch-icon.png',
  'apple-touch-icon.png?v=shear-v1'
];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf('shear-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request).then(function (hit) {
    return hit || fetch(e.request).then(function (res) {
      if (res && res.status === 200 && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
      }
      return res;
    });
  }));
});
