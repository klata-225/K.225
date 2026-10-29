/*
 * Service worker KLATA : l'application s'ouvre même avec un réseau faible.
 *
 * - pages : réseau d'abord ; seule une page HTML valide (200, text/html) d'une
 *   adresse de l'application est gardée, et resservie hors ligne. Les autres
 *   adresses (/admin, /api, administration Django…) ne passent jamais
 *   par ce cache ;
 * - fichiers de l'application (/assets : noms hachés, immuables ; icônes) :
 *   cache d'abord, enregistrés à la première lecture, pour que les écrans déjà
 *   ouverts une fois se rouvrent hors ligne ;
 * - API, y compris les photos envoyées (liens signés /api/v1/fichiers/…) :
 *   jamais mises en cache (données personnelles, liens temporaires).
 *
 * Le nom des caches change à chaque build (VERSION, injectée par vite.config.ts) :
 * les anciens caches sont supprimés à l'activation. La page demande de les vider
 * à la déconnexion (message « klata:vider-caches »).
 */
const VERSION = 'v2-dev'; /* klata:version */
const PREFIXE = 'klata-';
const CACHE = `${PREFIXE}${VERSION}`;

/* Adresses de l'application (src/lib/routes.ts), remplacées au build */
const ROUTES = /* klata:routes */ [
  '/',
  '/comment-ca-marche',
  '/tarifs',
  '/a-propos',
  '/suivi',
  '/mentions-legales',
  '/declarer/perte',
  '/declarer/trouvaille',
  '/espace',
  '/espace/demandes',
  '/espace/pieces-retrouvees',
  '/espace/argent',
  '/espace/argent/retrait',
  '/espace/paiements',
  '/espace/payer',
  '/espace/notifications',
  '/commissariat',
  '/supervision',
] /* fin klata:routes */;

const COQUILLE = ['/', '/manifest.webmanifest', '/favicon.svg', '/icon-192.png'];

const routeConnue = pathname => {
  const chemin = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return ROUTES.includes(chemin);
};

const pageValide = reponse =>
  reponse &&
  reponse.ok &&
  reponse.status === 200 &&
  reponse.type === 'basic' &&
  !reponse.redirected &&
  (reponse.headers.get('content-type') || '').includes('text/html');

const fichierStatique = pathname =>
  pathname.startsWith('/assets/') || pathname.startsWith('/icon-') || COQUILLE.includes(pathname);

self.addEventListener('install', event => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then(cache => cache.addAll(COQUILLE))
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches
      .keys()
      .then(noms => Promise.all(noms.filter(nom => nom !== CACHE).map(nom => caches.delete(nom))))
      .then(() => self.clients.claim())
  );
});

/** Garde une copie d'un fichier statique valide */
const garder = (requete, reponse) => {
  if (!reponse || !reponse.ok || reponse.type !== 'basic') return Promise.resolve();
  const copie = reponse.clone();
  return caches.open(CACHE).then(cache => cache.put(requete, copie)).catch(() => undefined);
};

self.addEventListener('message', event => {
  const donnees = event.data || {};
  // La page liste les fichiers déjà chargés avant que le service worker ne la contrôle
  if (donnees.type === 'klata:garder' && Array.isArray(donnees.urls)) {
    event.waitUntil(
      caches.open(CACHE).then(cache =>
        Promise.all(
          donnees.urls
            .map(adresse => new URL(adresse, self.location.origin))
            .filter(url => url.origin === self.location.origin && url.pathname.startsWith('/assets/'))
            .map(url =>
              cache.match(url.pathname, { ignoreVary: true }).then(present =>
                present ? undefined : fetch(url.pathname).then(reponse => garder(url.pathname, reponse)).catch(() => undefined)
              )
            )
        )
      )
    );
  }
  // Déconnexion : plus rien de cette session sur l'appareil
  if (donnees.type === 'klata:vider-caches') {
    event.waitUntil(caches.keys().then(noms => Promise.all(noms.filter(nom => nom.startsWith(PREFIXE)).map(nom => caches.delete(nom)))));
  }
});

self.addEventListener('fetch', event => {
  const requete = event.request;
  if (requete.method !== 'GET') return;
  const url = new URL(requete.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api')) return;

  if (requete.mode === 'navigate') {
    // Adresse hors de l'application (administration, etc.) : le navigateur fait seul
    if (!routeConnue(url.pathname)) return;
    event.respondWith(
      fetch(requete)
        .then(reponse => {
          if (pageValide(reponse)) {
            const copie = reponse.clone();
            event.waitUntil(caches.open(CACHE).then(cache => cache.put('/', copie)).catch(() => undefined));
          }
          return reponse;
        })
        .catch(() => caches.match('/', { ignoreVary: true }).then(enCache => enCache || Response.error()))
    );
    return;
  }

  if (fichierStatique(url.pathname)) {
    event.respondWith(
      // ignoreVary : fichiers immuables, gardés quelle que soit l'origine de la requête (Vary: Origin)
      caches.match(requete, { ignoreVary: true }).then(
        enCache =>
          enCache ||
          fetch(requete).then(reponse => {
            event.waitUntil(garder(requete, reponse));
            return reponse;
          })
      )
    );
  }
});
