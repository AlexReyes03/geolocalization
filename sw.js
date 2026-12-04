// Identificador de versión para invalidar cachés obsoletos durante la fase activate.
const VERSION_CACHE = 'geo-reporte-v7';

// Activos críticos del App Shell precacheados durante la instalación del worker.
const RECURSOS_ESTATICOS = [
    './',
    './index.html',
    './styles.css',
    './geo-helper.js',
    './app.js',
    './manifest.json',
    './icon-192.png',
    './icon-512.png'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(VERSION_CACHE)
            .then((cache) => cache.addAll(RECURSOS_ESTATICOS))
            // Fuerza el paso a estado active sin esperar al cierre de clientes previos.
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((claves) => Promise.all(
                claves
                    .filter((clave) => clave !== VERSION_CACHE)
                    .map((clave) => caches.delete(clave))
            ))
            // Toma control inmediato de las pestañas abiertas bajo el scope del worker.
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') return;

    // Solo se interceptan peticiones del mismo origen para no alterar tráfico externo.
    const urlPeticion = new URL(event.request.url);
    if (urlPeticion.origin !== self.location.origin) return;

    // Estrategia cache-first con respaldo a red si el recurso no existe en Cache Storage.
    event.respondWith(
        caches.match(event.request)
            .then((respuestaCache) => respuestaCache || fetch(event.request))
    );
});
