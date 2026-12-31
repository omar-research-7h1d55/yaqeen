importScripts('store.js');

var V = 'yaqeen-v12';
var SHELL = ['./', './index.html', './store.js', './content.json', './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];

/* ---------- استقبال المشاركة (POST) ---------- */
function shareResponse(res) {
  if (res && res.error) return Response.redirect('./?error=' + res.error, 303);
  var n = (res && res.saved) || 0;
  if (!n && res && res.dup) return Response.redirect('./?imported=0&dup=' + res.dup, 303);
  if (!n && res && res.tooLarge) return Response.redirect('./?error=too-large', 303);
  return Response.redirect('./?imported=' + n, 303);
}

function handleShare(req) {
  return req.formData().then(function (fd) {
    var files = [];
    try { files = fd.getAll('videos') || []; } catch (e) { files = []; }
    files = files.filter(function (f) { return f && typeof f !== 'string' && f.size > 0; });
    if (!files.length) return Response.redirect('./?error=empty', 303);
    return YQ.saveVideos(files.map(function (f) { return { file: f }; }), null).then(shareResponse);
  }).catch(function () { return Response.redirect('./?error=failed', 303); });
}

/* ---------- install ---------- */
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(V).then(function (c) {
    return c.addAll(SHELL).catch(function () {});
  }).then(function () {
    return fetch('content.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (d) {
      var urls = [];
      d.items.forEach(function (it) { if (it.src) urls.push(it.src); if (it.poster) urls.push(it.poster); });
      return caches.open(V).then(function (c) {
        var i = 0;
        function next() {
          if (i >= urls.length) return;
          var u = urls[i++];
          c.match(u).then(function (hit) {
            if (hit) return next();
            return fetch(u).then(function (res) { if (res.ok) return c.put(u, res); }).catch(function () {}).then(next);
          });
        }
        next();
      });
    }).catch(function () {});
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.map(function (k) { if (k !== V) return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

/* ---------- fetch ---------- */
self.addEventListener('fetch', function (e) {
  var req = e.request;
  var url = new URL(req.url);

  if (req.method === 'POST') {
    if (url.origin === location.origin && /\/share-target\/?$/.test(url.pathname)) {
      e.respondWith(handleShare(req));
    }
    return;
  }
  if (req.method !== 'GET') return;
  if (url.origin !== location.origin) return;

  /* فيديوهات المكتبة: تتحفظ عند أول تشغيل، وبعدها تشتغل من غير نت
     (بنطلب الملف كامل مرة واحدة عشان يتحفظ، مش range) */
  if (/\.mp4$/i.test(url.pathname)) {
    e.respondWith(caches.open(V).then(function (c) {
      return c.match(url.href).then(function (hit) {
        if (hit) return hit;
        return fetch(url.href, { cache: 'no-store' }).then(function (res) {
          if (res.ok && res.status === 200) {
            var copy = res.clone();
            c.put(url.href, copy).catch(function () {});
          }
          return res;
        }).catch(function () { return fetch(req); });
      });
    }).catch(function () { return fetch(req); }));
    return;
  }

  if (req.mode === 'navigate') {
    e.respondWith(caches.open(V).then(function (c) {
      return c.match('./index.html').then(function (hit) {
        var net = fetch(req).then(function (res) { c.put('./index.html', res.clone()); return res; }).catch(function () { return hit; });
        return hit || net;
      });
    }));
    return;
  }
  e.respondWith(caches.open(V).then(function (c) {
    return c.match(req, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) { if (res.ok) c.put(req, res.clone()); return res; });
    });
  }).catch(function () { return fetch(req); }));
});
