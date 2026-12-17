/*
  Kvittoappen – sw.js (service worker)
  VERSION 5.04
  5.04 – Ny cacheversion.
  5.03 – Ny cacheversion.
  5.02 – Ny cacheversion.
  5.01 – Ny cacheversion (granskning i telefonen).
  2.02  – Ny cacheversion.
  2.01  – Ny cacheversion, ny ikon.
  2.009 – Ny cacheversion, ikon i 1024 px.
  2.008 – Ny cacheversion.
  2.007 – Frågar alltid GitHub om filen har ändrats (Chromes sparade kopia förbigås),
          så att nya versioner slår igenom vid nästa start.
  2.006 – Ny cacheversion för appen 2.006.
  2.005 – Ny cacheversion för appen 2.005.
  2.004 – Ny cacheversion för appen 2.004.
  2.003 – Första versionen. Hämtar alltid senaste versionen från nätet och
          använder sparad kopia bara när telefonen saknar uppkoppling.
*/
const CACHE = 'kvittoappen-5.04';
const FILER = ['./', './index.html', './app.js', './manifest.webmanifest', './ikon-192.png', './ikon-512.png', './ikon-1024.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(FILER.map(f => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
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
    fetch(url.href, { cache: 'no-cache' })
      .then(svar => {
        const kopia = svar.clone();
        caches.open(CACHE).then(c => c.put(e.request, kopia));
        return svar;
      })
      .catch(() => caches.match(e.request))
  );
});
