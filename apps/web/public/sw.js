/*
  Service Worker for Eternal PWA
  Provides offline caching for public static assets with strict security boundaries.
*/

const CACHE_VERSION = 'v2';
const CACHE_NAME = `eternal-pwa-${CACHE_VERSION}`;
const OFFLINE_URL = '/offline';

const PRECACHE_URLS = ['/manifest.json', '/favicon.svg'];

function isCacheableRequest(request, url) {
  if (request.method !== 'GET') {
    return false;
  }

  // Never cache API routes
  if (url.pathname.startsWith('/api/') || url.pathname === '/api') {
    return false;
  }

  // Never cache authenticated requests
  if (request.headers.has('Authorization') || request.headers.has('Cookie')) {
    return false;
  }

  return true;
}

function isCacheableResponse(response) {
  if (!response || response.status !== 200 || response.type !== 'basic') {
    return false;
  }

  const cacheControl = (response.headers.get('Cache-Control') || '').toLowerCase();
  if (cacheControl.includes('no-store') || cacheControl.includes('private')) {
    return false;
  }

  return true;
}

self.addEventListener('install', (event) => {
  self.skipWaiting();

  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(PRECACHE_URLS);
    }),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cache) => {
          if (cache !== CACHE_NAME) {
            return caches.delete(cache);
          }
          return undefined;
        }),
      );
    }),
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  if (event.origin !== self.location.origin) {
    return;
  }
  if (event.data && (event.data.type === 'LOGOUT' || event.data.type === 'CLEAR_CACHE')) {
    event.waitUntil(
      caches.keys().then((cacheNames) => {
        return Promise.all(cacheNames.map((cache) => caches.delete(cache)));
      }),
    );
  }
});

// Fetch event - network-first for HTML, cache-first for public static assets, never cache API
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  if (!isCacheableRequest(event.request, url)) {
    return;
  }

  // App shell and HTML - Network-First
  if (event.request.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname === '/') {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (isCacheableResponse(response)) {
            const responseToCache = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseToCache);
            });
          }
          return response;
        })
        .catch(() => {
          return caches.match(event.request).then((cachedResponse) => {
            return (
              cachedResponse ||
              caches.match(OFFLINE_URL) ||
              new Response('Offline', { status: 503 })
            );
          });
        }),
    );
    return;
  }

  // Public static images and assets - Cache-First
  if (url.pathname.match(/\.(png|jpg|jpeg|svg|webp|gif|css|js|json|woff2?)$/)) {
    event.respondWith(
      caches.match(event.request).then((cachedResponse) => {
        if (cachedResponse) {
          return cachedResponse;
        }
        return fetch(event.request).then((response) => {
          if (isCacheableResponse(response)) {
            const responseToCache = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseToCache);
            });
          }
          return response;
        });
      }),
    );
  }
});

// Listen for sync events to queue actions when back online
self.addEventListener('sync', (event) => {
  if (event.tag === 'queue-actions') {
    event.waitUntil(Promise.resolve());
  }
});
