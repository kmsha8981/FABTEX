const CACHE_NAME = "fabtex-shell-v0.2.2";
const APP_SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icons/fabtex-icon.svg", "./css/app.css",
  "./js/app.js", "./js/config.js", "./js/core/constants.js", "./js/core/errors.js",
  "./js/core/result.js", "./js/db/database.js", "./js/db/schema.js",
  "./js/db/migrations.js", "./js/db/transactions.js",
  "./js/repositories/base-repository.js", "./js/repositories/metadata-repository.js",
  "./js/services/id-service.js", "./js/services/validation-service.js",
  "./js/services/audit-service.js", "./js/services/crypto-service.js",
  "./js/services/key-management-service.js", "./js/services/backup-service.js", "./js/services/temporary-restore-service.js",
  "./js/services/diagnostics-service.js", "./js/utils/date-time.js", "./js/utils/file-utils.js"];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Only the static application shell is cached. Business data remains in IndexedDB.
  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    if (response.ok && (request.destination === "script" || request.destination === "style" || request.destination === "document" || url.pathname.endsWith(".webmanifest"))) {
      const copy = response.clone();
      caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
    }
    return response;
  }).catch(error => {
    // Return the app shell only for navigations. Never serve HTML as a failed
    // JavaScript/CSS module response, which would cause confusing parse errors.
    if (request.mode === "navigate") return caches.match("./index.html");
    throw error;
  })));
});
