const CACHE_NAME = 'dt-utilities-v2';
const SHELL_ASSETS = [
  './',
  './index.html',
  './css/utility.css',
  './js/app.js',
  './js/utils.js',
  './js/tools/dev-tools.js',
  './js/tools/pdf-tools.js',
  './js/tools/image-tools.js',
  './js/tools/media-tools.js',
  './js/tools/qr-tools.js',
  './js/tools/p2p-tools.js',
  './js/tools/security-tools.js',
  './js/tools/scanner-tools.js',
  './js/tools/hardware-tools.js',
  './manifest.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const fetchPromise = fetch(event.request)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
