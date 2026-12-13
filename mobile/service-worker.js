const CACHE_NAME = 'linggan-mobile-v1';
const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './workspace-core.js',
  './task-groups.js',
  './manifest.webmanifest',
  './icon-512.png',
  './vendor/lucide.css',
  './vendor/lucide.woff2',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('linggan-mobile-') && key !== CACHE_NAME).map(key => caches.delete(key)),
  )));
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.ok) {
        const cache = await caches.open(CACHE_NAME);
        cache.put(request, response.clone());
      }
      return response;
    } catch {
      return await caches.match(request) || caches.match('./index.html');
    }
  })());
});
