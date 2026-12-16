/* ============================================================
   OPERATION PASS — service worker
   Network first, so a normal reload always gets the current
   build; the cache is only there for when the connection is gone.
   ============================================================ */
const BUILD = "20261216-193200";
const PREFIX = "op-shell-";
const CACHE = PREFIX + BUILD;

/* The shell is cached at install so a device that has just taken an
   update still opens with no connection, without waiting for a second visit. */
const SHELL = [
  "./", "index.html", "tminus.html", "styles.css", "tminus.css",
  "data.js", "app.js", "render.js", "ui.js", "tminus.js", "sync-core.js", "build.json"
];

self.addEventListener("install", function (event) {
  event.waitUntil((async function () {
    try {
      const cache = await caches.open(CACHE);
      await Promise.all(SHELL.map(function (u) { return cache.add(u).catch(function () {}); }));
    } catch (err) { /* offline install: the fetch handler fills it later */ }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", function (event) {
  event.waitUntil((async function () {
    /* Cache Storage is shared across the whole origin, so only ever delete
       this app's own caches. The fitness tracker's cache lives here too. */
    const keys = await caches.keys();
    await Promise.all(keys.filter(function (k) {
      return k.indexOf(PREFIX) === 0 && k !== CACHE;
    }).map(function (k) { return caches.delete(k); }));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", function (event) {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith((async function () {
    try {
      const fresh = await fetch(req, { cache: "no-store" });
      if (fresh && fresh.ok) {
        const copy = fresh.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy).catch(function () {}); }).catch(function () {});
        return fresh;
      }
      throw new Error("bad status " + (fresh && fresh.status));
    } catch (err) {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === "navigate") {
        const shell = await cache.match("index.html", { ignoreSearch: true });
        if (shell) return shell;
      }
      return new Response("Offline and nothing cached yet.", {
        status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" }
      });
    }
  })());
});
