// The production build injects the content fingerprint and list of shell files.
const { cache, files } = __SHELL__;
const paths = new Set(files);
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(cache)
      .then((store) =>
        store.addAll(
          files.map((path) => new Request(path, { cache: "reload" })),
        ),
      ),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith("marketlens-shell-") && key !== cache)
          await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  const path = url.pathname === "/index.html" ? "/" : url.pathname;
  if (!paths.has(path)) return;
  event.respondWith(
    caches
      .open(cache)
      .then(async (store) => (await store.match(path)) || fetch(request)),
  );
});
