// Offline support: the whole app is cached at install, then served cache-first.
const VERSION = 'ascension-1.0.0';
const FILES = ['./', './index.html', './manifest.json', './css/app.css', './fonts/adventor-regular.woff', './fonts/adventor-bold.woff', ...['app', 'time', 'store', 'logic', 'analytics', 'ui', 'charts', 'gfx', 'shaders', 'geometry'].map((f) => `./js/${f}.js`), ...[180, 192, 512].map((s) => `./icons/icon-${s}.png`)];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('ascension-') && x !== VERSION).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).catch(() => (e.request.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
});
self.addEventListener('notificationclick', (e) => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then((c) => (c[0] ? c[0].focus() : self.clients.openWindow('./')))); });
