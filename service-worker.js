const CACHE_NAME = 'zenith-tracker-v6';
const urlsToCache = [
  './',
  './index.html',
  './manifest.json',
  'https://i.ibb.co.com/nqYKsJTY/photo-6120477617308765612-x.jpg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        return cache.addAll(urlsToCache);
      })
  );
  self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  // Strategi Network First untuk navigasi HTML
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
            // Jika server merespon 404 (Not Found), kembalikan index.html dari cache
            // Ini menangani kasus refresh di route SPA atau start_url PWA jika file _redirects belum efektif
            if (response.status === 404) {
                return caches.match('./index.html');
            }
            return response;
        })
        .catch(() => {
          // Jika offline total, kembalikan index.html dari cache
          return caches.match('./index.html');
        })
    );
    return;
  }

  // Strategi Stale-While-Revalidate untuk aset statis
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      const fetchPromise = fetch(event.request).then((networkResponse) => {
        // Hanya cache respon valid
        if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
           const responseToCache = networkResponse.clone();
           caches.open(CACHE_NAME).then((cache) => {
             cache.put(event.request, responseToCache);
           });
        }
        return networkResponse;
      }).catch(() => {
         // Jika offline dan fetch gagal, tidak apa-apa jika sudah ada cachedResponse
      });

      return cachedResponse || fetchPromise;
    })
  );
});

self.addEventListener('activate', (event) => {
  const cacheWhitelist = [CACHE_NAME];
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheWhitelist.indexOf(cacheName) === -1) {
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  self.clients.claim();
});