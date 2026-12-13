const CACHE='tidekeeper-tk-loop1';
const ASSETS=['./','index.html','game.html','game.html?v=tk-loop1','sim.js','sim.js?v=tk-loop1','levels.js','levels.js?v=tk-loop1','sail.js','sail.js?v=tk-loop1','loop.js','loop.js?v=tk-loop1','scene.js','scene.js?v=tk-loop1','main.js','main.js?v=tk-loop1','vendor/three.module.min.js','vendor/three.module.min.js?v=tk-loop1','manifest.webmanifest','icon-192.png','icon-512.png','icon-maskable-512.png','apple-touch-icon.png','../../styles.css?v=play-fill','../../favicon.svg'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>Promise.all(ASSETS.map(a=>c.add(a).catch(()=>{})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('tidekeeper-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
// Network first, so a fresh deploy always wins; cache is only the offline fallback.
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const cp=r.clone();caches.open(CACHE).then(c=>c.put(e.request,cp)).catch(()=>{})}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(m=>m||caches.match('game.html'))));
});
