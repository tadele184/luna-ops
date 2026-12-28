// Keeps the app working with a weak signal. The page itself is always fetched fresh when online.
var CACHE = "luna-ops-41.0.2";
var FILES = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "exceljs.min.js", "jszip.min.js", "luna-goat.webp", "luna-ting.mp3"];
self.addEventListener("install", function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener("activate", function (e) { e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); })); });
self.addEventListener("fetch", function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;          // the server (Google) is never cached
  if (/version\.json$/.test(u.pathname)) return;                                   // the update check always asks the internet
  // 41.0.2: the page comes from the internet when it answers within 3 seconds; on a weak signal the saved copy opens at
  // once and the fresh page is saved for next time (the update check then brings in any new release by itself)
  if (e.request.mode === "navigate" || u.pathname.slice(-5) === ".html" || u.pathname.slice(-1) === "/") {
    var net = fetch(e.request, { cache: "no-store" }).then(function (r) { if (r && r.ok) { var c = r.clone(); caches.open(CACHE).then(function (ca) { ca.put(e.request, c); }); } return r; });
    var saved = function () { return caches.match(e.request).then(function (r) { return r || caches.match("index.html"); }); };
    e.respondWith(new Promise(function (ok) {
      var done = false, fin = function (r) { if (!done && r) { done = true; ok(r); } };
      var t = setTimeout(function () { saved().then(function (r) { if (r) fin(r); }); }, 3000);
      net.then(function (r) { clearTimeout(t); fin(r); }, function () { clearTimeout(t); saved().then(function (r) { fin(r || Response.error()); }); });
    }));
    e.waitUntil(net.catch(function () {}));
    return;
  }
  e.respondWith(caches.match(e.request).then(function (r) { return r || fetch(e.request); }));
});
