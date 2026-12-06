/* 마음장부 서비스 워커: 인터넷이 없어도 앱이 열리도록 파일을 저장해 둡니다 */
const CACHE = 'maeumjangbu-v2';
const ASSETS = [
  './', './index.html', './manifest.webmanifest', './privacy.html', './css/style.css',
  './js/util.js', './js/store.js', './js/calc.js', './js/parser.js', './js/money.js', './js/sheet.js', './js/ui.js',
  './js/forms/entry.js', './js/forms/paste.js', './js/forms/review.js', './js/forms/bankimport.js',
  './js/forms/bulk.js', './js/forms/settings.js',
  './js/views/home.js', './js/views/ledger.js', './js/views/people.js', './js/views/calc.js',
  './js/native.js', './js/app.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// 네트워크 우선: 온라인이면 늘 최신 파일을, 오프라인이면 저장해 둔 파일을 씁니다.
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(req)
      .then(res => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(cache => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || caches.match('./index.html')))
  );
});
