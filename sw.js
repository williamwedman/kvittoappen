/*
  Kvittoappen – sw.js (service worker)
  VERSION 2.006
  2.006 – Ny cacheversion för appen 2.006.
  2.005 – Ny cacheversion för appen 2.005.
  2.004 – Ny cacheversion för appen 2.004.
  2.003 – Första versionen. Hämtar alltid senaste versionen från nätet och
          använder sparad kopia bara när telefonen saknar uppkoppling.
*/
const CACHE = 'kvittoappen-2.006';
const FILER = ['./', './index.html', './app.js', './manifest.webmanifest', './ikon-192.png', './ikon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILER)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(nycklar => Promise.all(nycklar.filter(n => n !== CACHE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then(svar => {
        const kopia = svar.clone();
        caches.open(CACHE).then(c => c.put(e.request, kopia));
        return svar;
      })
      .catch(() => caches.match(e.request))
  );
});
