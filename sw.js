// Keeps a copy of the app on the device so it still opens without internet.
// It only ever stores the app's own files, never your money data.
const CACHE = 'money-tracker-2';
const FILES = ['./', 'index.html', 'style.css', 'js/app.js', 'js/money.js', 'js/store.js', 'js/icons.js', 'js/charts.js', 'lib/qrcode.js', 'fonts/figtree.woff2', 'icons/icon-192.png', 'manifest.webmanifest'];

self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())
));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(names => Promise.all(names.filter(n => n.startsWith('money-tracker-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())
));

// Try the internet first so updates arrive by themselves. If it is slow or gone, use the saved copy.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const fresh = fetch(e.request, { cache: 'no-cache' }).then(res => {
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return res;
  });
  fresh.catch(() => {});
  const saved = () => caches.match(e.request, { ignoreSearch: true });
  e.respondWith(Promise.race([fresh, new Promise((_, no) => setTimeout(no, 3000))]).catch(() => saved().then(hit => hit || fresh)));
});
