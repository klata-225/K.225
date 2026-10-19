/**
 * Service worker : enregistrement, mise en cache des fichiers déjà chargés,
 * et vidage des caches à la déconnexion. Voir public/sw.js.
 */

const PREFIXE_CACHE = 'klata-';

/** Fichiers /assets chargés par cette page (avant que le service worker ne la contrôle) */
const fichiersCharges = () =>
  performance
    .getEntriesByType('resource')
    .map(entree => entree.name)
    .filter(adresse => {
      try {
        const url = new URL(adresse);
        return url.origin === window.location.origin && url.pathname.startsWith('/assets/');
      } catch {
        return false;
      }
    });

/** Production seulement : en développement, le cache gênerait le rechargement à chaud. */
export function enregistrerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then(enregistrement => {
        enregistrement.active?.postMessage({ type: 'klata:garder', urls: fichiersCharges() });
      })
      .catch(() => undefined);
  });
}

/**
 * Déconnexion : supprime les caches de l'application sur cet appareil
 * (directement, et par le service worker s'il est actif).
 */
export async function viderCachesApplication() {
  try {
    navigator.serviceWorker?.controller?.postMessage({ type: 'klata:vider-caches' });
  } catch {
    // Pas de service worker
  }
  if (typeof caches === 'undefined') return;
  try {
    const noms = await caches.keys();
    await Promise.all(noms.filter(nom => nom.startsWith(PREFIXE_CACHE)).map(nom => caches.delete(nom)));
  } catch {
    // Stockage indisponible
  }
}
