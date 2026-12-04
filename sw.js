// DIG Ledger offline support.
// App files are cached on install; the text-reading engine and fonts are cached the first time they load.
const VERSION = 'dig-ledger-v33';
const APP_FILES = [
  './',
  './index.html',
  './matcher.js',
  './schedule.js',
  './schedule.csv',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
  './favicon.png',
];
const RUNTIME_HOSTS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com', 'tessdata.projectnaptha.com'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(APP_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== 'dig-ledger-runtime').map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // App files: network first so updates arrive, cache when offline.
  // Only a good answer replaces the saved copy. An error page (site down, 404) never
  // overwrites it: the saved app is shown instead, so the log stays reachable.
  if (url.origin === self.location.origin) {
    const fromCache = () => caches.match(req).then((hit) => hit || caches.match('./index.html'));
    event.respondWith(
      fetch(req)
        .then((res) => {
          // A redirect is the sign-in page (session expired): show it, but don't save it.
          if (res.redirected || res.type === 'opaqueredirect') return res;
          if (!res.ok) return fromCache().then((hit) => hit || res);
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => fromCache())
    );
    return;
  }

  // Engine and font files are versioned and never change: cache first.
  if (RUNTIME_HOSTS.includes(url.hostname)) {
    event.respondWith(
      caches.open('dig-ledger-runtime').then((c) =>
        c.match(req).then((hit) => hit || fetch(req).then((res) => {
          if (res.ok || res.type === 'opaque') c.put(req, res.clone());
          return res;
        }))
      )
    );
  }
});
