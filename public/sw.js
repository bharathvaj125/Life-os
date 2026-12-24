// Minimal service worker. It exists so the app can be installed and shows a friendly page when offline.
// It deliberately caches nothing else, so a new deploy is never hidden behind stale pages.
const CACHE = "lifeos-offline-v2";
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(OFFLINE_URL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(openPage(event.request));
});

// A phone switching networks, or the server waking up, often fails the first try and works a moment later.
// So a page load is tried three times over about five seconds before the offline page is shown.
async function openPage(request) {
  const waits = request.method === "GET" ? [0, 1500, 3500] : [0];
  for (const wait of waits) {
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    try {
      return await fetch(request);
    } catch {
      // try again
    }
  }
  return (await caches.match(OFFLINE_URL)) || Response.error();
}
