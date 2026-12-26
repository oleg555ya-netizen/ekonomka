const VERSION = "ekonomka-sw-v2";

function cacheName() {
  return `${VERSION}:${self.location.origin}`;
}

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key.startsWith("ekonomka-sw-") && key !== cacheName()).map((key) => caches.delete(key))),
    ).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === "navigate" || request.destination === "document") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          void caches.open(cacheName()).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(() => caches.open(cacheName()).then((cache) => cache.match(request)).then((cached) => cached || Response.error())),
    );
    return;
  }
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          void caches.open(cacheName()).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.open(cacheName()).then((cache) => cache.match(request)).then((cached) => cached || Response.error())),
  );
});
