/*
 * Service worker of the old address (www.darvikstore.in) after the move.
 *
 * The previous worker answered every page visit from its own cache, so a returning
 * visitor would never reach the server's redirect. This one takes its place at the
 * same address and sends each page visit to moved.html, which hands the saved
 * practice history to the new address and then removes this worker.
 */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  // The old app files stay until moved.html is done: open tabs still load them.
  event.waitUntil(self.clients.claim());
});
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname === "/moved.html" || url.pathname === "/moved.js") return;
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        // Offline practice keeps working until the visitor is online again.
        const shell = self.navigator.onLine ? null : await caches.match("/index.html");
        return shell || Response.redirect(`/moved.html?to=${encodeURIComponent(url.pathname + url.search)}`, 302);
      })(),
    );
    return;
  }
  event.respondWith(caches.match(request).then((cached) => cached || fetch(request)));
});
