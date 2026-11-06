/* global self, caches, fetch, URL, Request, Response */
/**
 * IOU service worker — this is what lets the installed web app open with no
 * internet connection.
 *
 * `npm run build:web` copies this file to dist/sw.js and adds, at the top,
 * the list of files to keep offline (`self.__PRECACHE__`). Don't edit
 * dist/sw.js by hand.
 *
 * How it works:
 *  - On install, it downloads the app (HTML, JavaScript, icon font, images)
 *    into a cache named after this build's version.
 *  - When the app is opened, everything is served from that cache first, so
 *    it opens instantly and works offline.
 *  - When a new version is deployed, the browser notices sw.js changed,
 *    installs the new version in the background and removes the old one;
 *    the app then shows "New version available — tap to update".
 *  - Requests to Supabase (your data) are NOT cached here; the app keeps its
 *    own offline copy of your data (lib/data.tsx). Profile photos from
 *    Supabase Storage are cached so they show offline too.
 */

const { version: VERSION, required: REQUIRED, optional: OPTIONAL } =
  self.__PRECACHE__;

const PRECACHE = `iou-precache-${VERSION}`;
const RUNTIME = "iou-runtime";
const IMAGES = "iou-images";
const APP_SHELL = "/";

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(PRECACHE);
      // `cache: "reload"` skips the browser's HTTP cache so we never store
      // a stale file. The page and JS bundle must succeed; the rest is
      // best-effort (it is fetched and cached on first use otherwise).
      await cache.addAll(REQUIRED.map((url) => new Request(url, { cache: "reload" })));
      await Promise.all(
        OPTIONAL.map((url) =>
          cache.add(new Request(url, { cache: "reload" })).catch(() => {})
        )
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name !== PRECACHE && name !== RUNTIME && name !== IMAGES)
          .filter((name) => name.startsWith("iou-"))
          .map((name) => caches.delete(name))
      );
      // Files cached at runtime belong to the old version; start fresh.
      await caches.delete(RUNTIME);
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (url.origin === self.location.origin) {
    // Every page of the app is the same single-page app shell.
    if (request.mode === "navigate") {
      event.respondWith(serveAppShell(request));
      return;
    }
    event.respondWith(cacheFirst(request));
    return;
  }

  // Profile photos (Supabase Storage public URLs).
  if (url.pathname.includes("/storage/v1/object/public/")) {
    event.respondWith(staleWhileRevalidate(request, IMAGES));
  }
  // Anything else (Supabase API / login) goes straight to the network.
});

async function serveAppShell(request) {
  const cached = await caches.match(APP_SHELL, { cacheName: PRECACHE });
  if (cached) return cached;
  try {
    return await fetch(request);
  } catch {
    return new Response("IOU is offline and hasn't been saved on this device yet.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request, { ignoreSearch: true });
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(RUNTIME);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    return Response.error();
  }
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (response.ok || response.type === "opaque") cache.put(request, response.clone());
      return response;
    })
    .catch(() => undefined);
  return cached ?? (await network) ?? Response.error();
}
