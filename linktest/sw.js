// Minimal service worker: makes the page installable and usable offline.
var CACHE = 'linktest-v1';
var FILES = ['./', './index.html', './style.css', './app.js', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (u.origin !== location.origin) return;
  // Ignore the query string so a share (index.html?title=…) still loads offline.
  e.respondWith(fetch(e.request).catch(function () {
    return caches.match(e.request, { ignoreSearch: true });
  }));
});
