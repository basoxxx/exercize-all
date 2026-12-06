// sw.js (P1): offline cache. VERSION is stamped with the short SHA at deploy time.
const VERSION = '__BUILD__';
const CACHE = 'ea-' + VERSION;

const PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/base.css',
  './css/components.css',
  './css/library.css',
  './css/workout.css',
  './css/modules.css',
  './css/progress.css',
  './css/challenges.css',
  './js/app.js',
  './js/core/router.js',
  './js/core/store.js',
  './js/core/ui.js',
  './js/core/fx.js',
  './js/core/clock.js',
  './js/data/exercises.js',
  './js/data/poses.js',
  './js/figure/figure.js',
  './js/data/runs.js',
  './js/data/kegel.js',
  './js/data/challenges.js',
  './js/engine/programs.js',
  './js/engine/progression.js',
  './js/engine/stats.js',
  './js/views/home.js',
  './js/views/onboarding.js',
  './js/views/explore.js',
  './js/views/library.js',
  './js/views/plan.js',
  './js/views/player.js',
  './js/views/run.js',
  './js/views/kegel.js',
  './js/views/timers.js',
  './js/views/progress.js',
  './js/views/settings.js',
  './js/views/challenges.js',
  './assets/icons/icon.svg',
  './assets/icons/icon-180.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' }))))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('ea-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

// Stale-while-revalidate for same-origin GET; navigations fall back to the cached index.html.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const isNav = req.mode === 'navigate';

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req, { ignoreSearch: isNav });
    const network = fetch(req).then((res) => {
      if (res && res.ok && res.type === 'basic') cache.put(req, res.clone()).catch(() => {});
      return res;
    }).catch(() => null);
    if (cached) {
      event.waitUntil(network);
      return cached;
    }
    const res = await network;
    if (res) return res;
    if (isNav) {
      const shell = (await cache.match('./index.html')) || (await cache.match('./'));
      if (shell) return shell;
    }
    return Response.error();
  })());
});
