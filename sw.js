// 온라인이면 항상 최신 파일을, 오프라인이면 저장해 둔 파일을 쓴다. 음성은 기기에 저장하지 않는다.
const CACHE = 'hanmunjang-v1';
const FILES = [
  './', 'manifest.webmanifest', 'icons/icon.svg', 'styles/app.css',
  'src/main.js', 'src/audio.js', 'src/cloud.js', 'src/config.js', 'src/content.js', 'src/dates.js', 'src/merge.js', 'src/native.js', 'src/session.js', 'src/srs.js',
  'src/store.js', 'src/ui.js', 'src/views/browse.js', 'src/views/home.js', 'src/views/shared.js',
  'src/views/stats.js', 'src/views/study.js',
  'data/categories.json', 'data/sentences/daily.json', 'data/sentences/work.json',
  'data/sentences/travel.json', 'data/sentences/dining.json', 'data/sentences/feelings.json',
  'data/sentences/relationships.json', 'data/sentences/questions.json', 'data/sentences/situations.json',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k.startsWith('hanmunjang-')).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/audio/')) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy)));
        }
        return res;
      })
      .catch(async () => (await caches.match(e.request, { ignoreSearch: true })) ?? Response.error()),
  );
});
