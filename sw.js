// Keeps the app shell for quick and offline starts. Data always comes from Firestore, never from this cache.
const CACHE = 'dls-shell-v39';
const SHELL = ['./', 'index.html', 'css/shell.css', 'css/style.css', 'css/app.css', 'js/app.js', 'js/firebase-config.js', 'js/mgmt.js', 'js/dash/core.js', 'js/dash/p1.js', 'js/dash/p23.js', 'manifest.webmanifest', 'icons/icon-192.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// Same-site files. Versioned files (?v=…) never change under the same version: from the cache when there, else the network.
// Everything else (the page itself): the network first, so an update shows at once; the cache only when offline.
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.searchParams.has('v')) {
    e.respondWith(caches.open(CACHE).then((c) => c.match(e.request).then((hit) => hit || fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; }))));
    return;
  }
  e.respondWith(fetch(e.request.url, {cache: 'no-cache', credentials: 'same-origin'}).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request).then((r) => r || caches.match('index.html'))));
});
