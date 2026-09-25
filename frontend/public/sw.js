/*
 * Service worker KLATA : l'application s'ouvre même avec un réseau faible.
 * - pages : réseau d'abord, sinon la dernière version en cache (application hors ligne) ;
 * - fichiers de l'application (/assets, icônes) : cache d'abord, ils ne changent pas de nom ;
 * - API et fichiers envoyés (/api, /media) : jamais mis en cache (données personnelles).
 */
const CACHE = 'klata-v1';
const COQUILLE = ['/', '/manifest.webmanifest', '/favicon.svg', '/icon-192.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(COQUILLE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(noms => Promise.all(noms.filter(nom => nom !== CACHE).map(nom => caches.delete(nom))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const requete = event.request;
  if (requete.method !== 'GET') return;
  const url = new URL(requete.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api') || url.pathname.startsWith('/media')) return;

  if (requete.mode === 'navigate') {
    event.respondWith(
      fetch(requete)
        .then(reponse => {
          const copie = reponse.clone();
          caches.open(CACHE).then(cache => cache.put('/', copie));
          return reponse;
        })
        .catch(() => caches.match('/'))
    );
    return;
  }

  if (url.pathname.startsWith('/assets/') || COQUILLE.includes(url.pathname) || url.pathname.startsWith('/icon-')) {
    event.respondWith(
      caches.match(requete).then(
        enCache =>
          enCache ||
          fetch(requete).then(reponse => {
            if (reponse.ok) {
              const copie = reponse.clone();
              caches.open(CACHE).then(cache => cache.put(requete, copie));
            }
            return reponse;
          })
      )
    );
  }
});
