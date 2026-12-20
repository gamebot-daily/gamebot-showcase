const CACHE = 'shear-ch1-6';
const ASSETS = [
  './',
  'index.html',
  'game.html',
  'game.html?v=shear-ch1-6',
  'main.js',
  'main.js?v=shear-ch1-6',
  'sim.js',
  'sim.js?v=shear-ch1-6',
  'scene.js',
  'scene.js?v=shear-ch1-6',
  'audio.js',
  'audio.js?v=shear-ch1-6',
  'textures.js',
  'textures.js?v=shear-ch1-6',
  'models.js',
  'models.js?v=shear-ch1-6',
  'rooms.js',
  'rooms.js?v=shear-ch1-6',
  'vendor/three.module.min.js',
  'manifest.webmanifest',
  '../../styles.css?v=play-fill',
  '../../favicon.svg',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('shear-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then(
      (r) =>
        r ||
        fetch(e.request).then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy));
          }
          return res;
        })
    )
  );
});