// Service worker: gør appen brugbar uden net. Alle filer i FILER + alle motiver gemmes ved installation.
// Hæv VERSION (samme som version.js) ved hver udgivelse, ellers får iPad'erne aldrig den nye udgave.
'use strict';
const VERSION = 'v0.3.0-udv.10';
const CACHE = 'tegnevaerk-' + VERSION;
importScripts('motiver.js'); // self.MOTIVER: listen over motivfiler

const FILER = [
  './',
  'index.html',
  'app.css',
  'app.js',
  'gem.js',
  'tegn.js',
  'laer.js',
  'lektioner.js',
  'motiver.js',
  'version.js',
  'manifest.json',
  'ikoner/ikon-180.png',
  'ikoner/ikon-192.png',
  'ikoner/ikon-512.png',
  'billeder/laerer-dino.png',
  'billeder/laerer-enhjorning.png',
  'lektioner/krone.png',
  'lektioner/lille-dino.png',
  'lektioner/regnbue.png',
  'lektioner/vulkan.png',
];

function alleFiler() {
  const m = self.MOTIVER || { farvelaeg: [], trin: [] };
  return FILER.concat(m.farvelaeg.map((x) => x.fil), m.trin.map((x) => x.fil));
}

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // cache: 'reload' = forbi browserens HTTP-cache, så en ny udgave aldrig blandes med gamle filer
    await cache.addAll(alleFiler().map((f) => new Request(f, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const navn of await caches.keys()) {
      if (navn.startsWith('tegnevaerk-') && navn !== CACHE) await caches.delete(navn);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const fundet = await cache.match(req, { ignoreSearch: true });
    if (fundet) return fundet;
    if (req.mode === 'navigate') {
      const side = await cache.match('index.html');
      if (side) return side;
    }
    return fetch(req);
  })());
});

self.addEventListener('message', (e) => {
  if (e.data === 'version' && e.source) e.source.postMessage({ version: VERSION });
});
