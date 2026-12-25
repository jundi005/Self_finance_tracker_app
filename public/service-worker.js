// Aplikasi tetap terbuka saat koneksi buruk. Data keuangan tidak pernah disimpan di cache ini.
const CACHE = 'kashari-v2';
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.add('/beranda')).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then((r) => { if (r.ok && (r.headers.get('content-type') || '').includes('text/html') && !/^\/(panduan|panduan-telegram|unduh)?$/.test(url.pathname)) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put('/beranda', copy))); } return r; }).catch(() => caches.match('/beranda')));
  } else if (url.pathname.startsWith('/assets/')) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))); } return r; })));
  }
});
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch { /* pesan kosong */ }
  e.waitUntil(self.registration.showNotification(d.title || 'Kashari', { body: d.body || '', tag: d.tag, data: { url: d.url || '/beranda' }, icon: '/icon-192.png', badge: '/badge.png', lang: 'id' }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '/produktivitas', self.location.origin); if (url.origin !== self.location.origin) return;
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(async (all) => {
    for (const c of all) { try { await c.focus(); await c.navigate(url.href); return; } catch { /* jendela lain */ } }
    await self.clients.openWindow(url.href);
  }));
});
