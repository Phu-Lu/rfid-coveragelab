// CoverageLab service worker: lets the installed app open without internet.
// Online, the newest version is always used; the saved copy is only a fallback.
const CACHE = 'coveragelab-v1';
const CORE = ['./', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
// Style files used by the IC & Label tab and the lesson.
const CDN = ['cdn.tailwindcss.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];
const WAIT_MS = 6000;

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })));
    try { await c.put('https://cdn.tailwindcss.com/', await fetch('https://cdn.tailwindcss.com/', { mode: 'no-cors' })); } catch (_) {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('coveragelab-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  const own = url.origin === self.location.origin && url.href.startsWith(self.registration.scope);
  if (!own && !CDN.includes(url.hostname)) return;
  const page = own && req.mode === 'navigate';

  const network = fetch(req).then(async res => {
    if (res.ok || res.type === 'opaque') {
      const copy = res.clone(), c = await caches.open(CACHE);
      // Only the app itself is saved under './', never another page in the same folder.
      const key = page ? (/\/(index\.html)?$/.test(url.pathname) ? './' : null) : req;
      if (key) await c.put(key, copy);
    }
    return res;
  });
  e.waitUntil(network.catch(() => {}));

  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const saved = await c.match(page ? './' : req, { ignoreVary: true });
    if (!saved) return network;
    if (!own) return saved;
    const slow = new Promise(r => setTimeout(() => r(saved), WAIT_MS));
    return Promise.race([network.catch(() => saved), slow]);
  })());
});
