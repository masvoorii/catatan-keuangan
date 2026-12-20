// Service Worker Catatan Keuangan (Network-first untuk app shell, bypass Firebase & API live)
const CACHE_NAME = 'catatan-keuangan-v2.2';
const CORE_ASSETS = [
  './',
  './index.html',
  './css/styles.css',
  './manifest.webmanifest',
  './icons/icon.svg',
  './js/app.js',
  './js/config.js',
  './js/firebase.js',
  './js/utils.js',
  './js/rates.js',
  './js/state.js',
  './js/charts.js',
  './js/ui/toast.js',
  './js/ui/dashboard.js',
  './js/ui/transactions.js',
  './js/ui/assets.js',
  './js/ui/analytics.js',
  './js/ui/modals.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Jangan cache request lintas-origin (Firebase RTDB/Auth, kurs API, CDN SheetJS)
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
  );
});
