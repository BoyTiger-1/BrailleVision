// Keeps the whole app on the device so it works with no connection. Built by vite.config.ts, which fills in the list.
const VERSION = '__VERSION__', FILES = __FILES__;
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then(async (c) => { for (const f of FILES) await c.add(new Request(f, { cache: 'reload' })); }).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('bv-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
// These two headers let the reader use more than one processor core. GitHub Pages cannot send them itself.
const isolate = (r) => { if (!r || r.status === 0 || r.type === 'opaque') return r; const h = new Headers(r.headers); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'require-corp'); h.set('Cross-Origin-Resource-Policy', 'same-origin'); return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h }); };
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async (c) => { const hit = await c.match(e.request.mode === 'navigate' ? './index.html' : e.request, { ignoreSearch: true, ignoreVary: true }); return isolate(hit ?? await fetch(e.request)); }));
});
