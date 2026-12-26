'use strict';
// 只管自己的网页文件：先走网络，不通才用存下来的。YouTube、歌词、搜索一律不拦
var CACHE = 'love-music-v1';
var FILES = ['./', './index.html', './style.css', './manifest.webmanifest', './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png']
  .concat(['hans', 'channels', 'songs', 'store', 'lyrics', 'search', 'radio', 'player', 'floating', 'panels', 'ui'].map(function (n) { return './js/' + n + '.js'; }));
self.addEventListener('install', function (event) {
  event.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (names) {
    return Promise.all(names.filter(function (n) { return n.indexOf('love-music-') === 0 && n !== CACHE; }).map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (event) {
  var url = event.request.url.split(/[?#]/)[0];
  if (event.request.method !== 'GET' || !FILES.some(function (f) { return new URL(f, self.registration.scope).href === url; })) return;
  event.respondWith(fetch(event.request).then(function (r) {
    if (r.ok && !r.redirected) { var copy = r.clone(); event.waitUntil(caches.open(CACHE).then(function (c) { return c.put(url, copy); })); }
    return r;
  }).catch(function () { return caches.match(url).then(function (c) { return c || Response.error(); }); }));
});
