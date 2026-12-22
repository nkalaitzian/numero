// Keeps a copy of the game, so it opens without a connection. The network comes first,
// so a new version shows up as soon as there is one.
const CACHE = "numero";
const FILES = [
  "./",
  "stylesheets/site.css",
  "javascripts/changelog.js",
  "javascripts/site.js",
  "images/logo/svg/horizontal-color.svg",
  "images/logo/svg/horizontal-dark.svg",
  "images/logo/png/horizontal-dark.png",
  "images/logo/icons/favicon.ico",
  "images/logo/icons/favicon.svg",
  "images/logo/icons/apple-touch-icon.png",
  "images/logo/icons/site.webmanifest",
  "images/logo/icons/icon-192.png",
  "images/logo/icons/icon-512.png",
  "images/logo/icons/maskable-512.png",
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method != "GET" || new URL(request.url).origin != self.location.origin) {
    return;
  }
  event.respondWith(fetchAndKeep(request));
});

async function fetchAndKeep(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    // A page address with a challenge in it is the same page, so it is not kept separately
    if (response.ok && !new URL(request.url).search) {
      await cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  } catch (error) {
    const kept = await cache.match(request, { ignoreSearch: true });
    if (kept) {
      return kept;
    }
    throw error;
  }
}
