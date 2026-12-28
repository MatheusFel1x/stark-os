// Ao publicar uma alteração no app, aumente a versão.
const CACHE = 'stark-os-v1.6.0';
const FILES = [
  './', './index.html', './manifest.webmanifest', './css/tokens.css', './css/base.css', './css/components.css', './css/layout.css', './css/views.css',
  './fonts/barlow-400.woff2', './fonts/barlow-500.woff2', './fonts/barlow-600.woff2', './fonts/barlow-sc-500.woff2', './fonts/barlow-sc-600.woff2',
  './js/boot.js', './js/app.js', './js/db.js', './js/store.js', './js/ui.js', './js/utils.js', './js/forms.js', './js/rules.js', './js/backup.js', './js/quickadd.js',
  './js/views/dashboard.js', './js/views/tasks.js', './js/views/schedule.js',
  './js/views/projects.js', './js/views/goals.js', './js/views/settings.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('stark-os-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c =>
    (await c.match(request, { ignoreSearch: true })) ||
    fetch(request).catch(() => request.mode === 'navigate' ? c.match('./index.html') : Response.error())));
});
