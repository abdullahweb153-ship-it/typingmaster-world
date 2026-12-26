/* Typing Master service worker: offline app shell.
   - Static same-origin files: cache-first, filled as they are used (and pre-cached below when possible).
   - Admin pages/scripts and config.runtime.js: never cached (network only).
   - Supabase and any other cross-origin request: not handled, so it goes straight to the network.
   Bump CACHE when the shell changes. */
var CACHE = 'tm-shell-v15';
var SHELL = [
  './', 'index.html', 'site.webmanifest',
  'css/main.css', 'css/seo.css', 'css/features.css',
  'js/vendor/three.min.js', 'config.js',
  'js/core/icons.js', 'js/data/content.js', 'js/core/util.js', 'js/core/security.js', 'js/core/store.js',
  'js/core/rewards.js', 'js/core/engine.js', 'js/core/keyboard.js', 'js/core/audio-fx.js', 'js/core/online.js',
  'js/core/three-bg.js', 'js/core/qr.js', 'js/features/certificate.js', 'assets/img/certificate-bg.svg',
  'assets/fonts/crimson-text-regular.ttf', 'assets/fonts/crimson-text-italic.ttf', 'assets/fonts/crimson-text-bold.ttf', 'assets/fonts/crimson-text-bold-italic.ttf', 'assets/fonts/tex-gyre-chorus.otf', 'js/ui/app.js', 'js/ui/screens.js', 'js/modes/run.js', 'js/modes/rain.js',
  'js/modes/race.js', 'js/modes/multi.js', 'js/features/progress.js', 'js/features/tools.js', 'js/features/cloud.js', 'js/features/social.js'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(SHELL.map(function (u) { return c.add(u).catch(function () { /* optional file */ }); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('tm-shell-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;           // Supabase and others: network
  if (url.pathname.indexOf('/admin') === 0 || url.pathname.indexOf('/js/admin/') === 0) return;  // never cache admin
  if (url.pathname.endsWith('/config.runtime.js')) return;                             // runtime config: always fresh
  e.respondWith(caches.open(CACHE).then(function (cache) {
    return cache.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.ok && res.type === 'basic') cache.put(req, res.clone());
        return res;
      }).catch(function () {
        if (req.mode === 'navigate') return cache.match('index.html');
        return Response.error();
      });
    });
  }));
});
