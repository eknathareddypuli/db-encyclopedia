// Network first, cache as fallback: visitors get updates at once and the site still works offline.
// Bump CACHE when files are added or removed.
const CACHE = 'db-eknathalabs-v2';
const ASSETS = ['./', 'index.html', 'favicon.svg', 'css/styles.css', 'css/v2.css',
  'js/theme.js', 'js/nav.js', 'js/core.js', 'js/app.js', 'js/encyclopedia.js', 'js/wizard.js', 'js/advisor.js',
  'js/tutorials.js', 'js/query-explainer.js', 'js/glossary.js', 'js/quiz.js', 'js/daily-challenge.js',
  'js/datatype-picker.js', 'js/tools.js', 'js/tools/isolation-visualizer.js', 'js/visitor-counter.js',
  'js/anim/scenes.js', 'js/anim/player.js',
  'js/data/databases.js', 'js/data/tutorials.js', 'js/data/quiz-questions.js',
  'js/data/playbooks.js', 'js/data/incidents.js', 'js/data/engineering.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(ASSETS.map(u => new Request(u, {cache: 'reload'}))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('db-eknathalabs-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;   // never touch the counter
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, {ignoreSearch: true})
      .then(hit => hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())))
  );
});
