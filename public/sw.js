// Network first, cache as fallback, so the app opens with no data. Bump CACHE to force a refresh.
// Paths are relative to where the app is hosted (e.g. GitHub Pages under /Ivory-Park-Athletics-Club/).
const CACHE = "ipac-v2";
const HOME = new URL("./", self.registration.scope).href;
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll([HOME, "./manifest.webmanifest", "./icon-192.png"]))); });
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== self.location.origin) return; // only the app itself, never club data or maps
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request).then((m) => m || (e.request.mode === "navigate" ? caches.match(HOME) : undefined))));
});
