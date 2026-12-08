/* Futter v2 – Service Worker: App-Shell offline verfügbar. API-Daten (Server-Freigaben) werden nie gecacht. */
const VERSION = 'futter-v2-b1-108';
const SHELL = ['./', 'assets/boot.js?v=b1-108', 'assets/agff-apps.js?v=b1-108', 'assets/app.css?v=b1-108', 'assets/k3.js?v=b1-108', 'assets/model.js?v=b1-108', 'assets/crypto.js?v=b1-108', 'assets/foto.js?v=b1-108', 'assets/wheel.js?v=b1-108', 'assets/io.js?v=b1-108', 'assets/kurs.js?v=b1-108', 'assets/naehrwert.js?v=b1-108', 'assets/ocr.js?v=b1-108', 'assets/statistik.js?v=b1-108', 'assets/assistent-fr.js?v=b1-108', 'assets/assistent-it.js?v=b1-108', 'assets/beratung.js?v=b1-108', 'assets/konservierbarkeit.js?v=b1-108', 'assets/textpruefung.js?v=b1-108', 'assets/assistent.js?v=b1-108', 'assets/plz-kanton.json', 'assets/eagff.json', 'assets/fachstellen.json', 'assets/sammel.js?v=b1-108', 'assets/schweiz.js?v=b1-108', 'assets/einzelfutter.json', 'assets/bilanz.js?v=b1-108', 'assets/knappheit.js?v=b1-108', 'assets/rueckmeldung.js?v=b1-108', 'assets/wiese.js?v=b1-108', 'assets/aufnahme.js?v=b1-108', 'assets/konto.js?v=b1-108', 'assets/laborregeln.js?v=b1-108', 'assets/laborauswertung.js?v=b1-108', 'assets/pflanzen.js?v=b1-108', 'assets/pool.js?v=b1-108', 'assets/auswahl.js?v=b1-108', 'assets/tastatur.js?v=b1-108', 'assets/mediathek.js?v=b1-108', 'assets/mediathek.css?v=b1-108', 'assets/mediathek.json?v=b1-108', 'assets/app.js?v=b1-108', 'assets/umzug.js?v=b1-108',
  'assets/bilder/stadien-page-1.webp', 'assets/bilder/knaulgras.webp', 'assets/bilder/rotklee.webp', 'assets/bilder/b2-stadien-1.webp', 'assets/bilder/wringprobe-1.webp', 'assets/bilder/gps-harvey.webp', 'assets/pflanzen.json',
  'assets/bilder/ref-er3.webp', 'assets/bilder/ref-er4.webp', 'assets/bilder/ref-er6.webp', 'assets/bilder/ref-lz3a.webp', 'assets/bilder/ref-lz3b.webp', 'assets/bilder/ref-lz4.webp', 'assets/bilder/ref-hf3.webp', 'assets/bilder/ref-hf4.webp',
  'assets/bilder/ref-st1.webp', 'assets/bilder/ref-st2.webp', 'assets/bilder/ref-st3.webp', 'assets/bilder/ref-st4.webp', 'assets/bilder/ref-st5.webp', 'assets/bilder/ref-st6.webp', 'assets/bilder/ref-st7.webp',
  'assets/bilder/ref-kg3.webp', 'assets/bilder/ref-kg4.webp', 'assets/bilder/ref-kg6.webp', 'assets/bilder/ref-rk3.webp', 'assets/bilder/ref-rk5.webp', 'assets/bilder/ref-rk6.webp',
  'assets/icon.svg', 'manifest.webmanifest', 'api/basis', 'assets/vendor/jspdf.umd.min.js', 'assets/vendor/qrcode.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('futter-v2') && k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const scope = new URL(self.registration.scope);
  if (!url.pathname.startsWith(scope.pathname)) return;
  const rel = url.pathname.slice(scope.pathname.length);
  if (rel.startsWith('api/') && rel !== 'api/basis') return; // Server-Freigaben immer live
  // Netzwerk zuerst (aktuelle Version), bei Offline aus dem Cache
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: rel === '' || e.request.mode === 'navigate' })
    .then((r) => r || (e.request.mode === 'navigate' ? caches.match('./') : undefined))));
});
