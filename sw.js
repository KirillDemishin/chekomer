const CACHE_NAME = 'receipt-scanner-v5';

const STATIC_ASSETS = [
    './',
    './index.html',
    './style.css',
    './app.js',
    './manifest.json',
    './icon.svg'
];

const CDN_ASSETS = [
    'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js',
    'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/lang/rus.traineddata.gz',
    'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/lang/eng.traineddata.gz'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
            .then(() => caches.open(CACHE_NAME).then((cache) =>
                Promise.allSettled(
                    CDN_ASSETS.map((url) => fetch(url).then((response) => {
                        if (response.ok) return cache.put(url, response);
                    }))
                )
            ))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
        ).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') return;
    const url = new URL(event.request.url);
    const isAppShell = url.origin === self.location.origin;

    if (isAppShell) {
        // network-first for app files so updates arrive without hard refresh
        event.respondWith(
            fetch(event.request).then((response) => {
                const copy = response.clone();
                caches.open(CACHE_NAME).then((cache) => { if (response.ok) cache.put(event.request, copy); });
                return response;
            }).catch(() => caches.match(event.request).then((cached) =>
                cached || (event.request.mode === 'navigate'
                    ? caches.match('./index.html')
                    : new Response('Offline', { status: 503 }))
            ))
        );
        return;
    }

    event.respondWith(
        caches.match(event.request).then((cached) => {
            if (cached) return cached;
            return fetch(event.request).then((response) => {
                const copy = response.clone();
                caches.open(CACHE_NAME).then((cache) => { if (response.ok) cache.put(event.request, copy); });
                return response;
            });
        }).catch(() => new Response('Offline', { status: 503 }))
    );
});
