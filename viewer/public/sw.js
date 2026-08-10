const STATIC_CACHE = "cinegu-static-v1";
const PRIVATE_CACHE = "cinegu-private-v1";
const PRIVATE_PATHS = ["/api/v1/assets/by-code/", "/api/v1/my-reservations"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(["/"])),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  const isPrivate = PRIVATE_PATHS.some((path) => url.pathname.startsWith(path));
  if (!isPrivate) return;
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok)
          caches
            .open(PRIVATE_CACHE)
            .then((cache) => cache.put(request, response.clone()));
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        return (
          cached ??
          new Response(
            JSON.stringify({
              error: {
                code: "OFFLINE_CACHE_MISS",
                message: "この情報は端末に保存されていません。",
              },
            }),
            { status: 503, headers: { "Content-Type": "application/json" } },
          )
        );
      }),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type !== "CLEAR_PRIVATE_CACHE") return;
  event.waitUntil(caches.delete(PRIVATE_CACHE));
});
