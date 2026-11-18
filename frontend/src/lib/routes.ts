/**
 * Adresses des écrans : chaque écran a son URL, le bouton retour du téléphone
 * fonctionne et un lien partagé ouvre le bon écran.
 *
 * En production, le serveur web doit renvoyer index.html pour toutes ces
 * adresses (voir docs/A_FAIRE_AVANT_PRODUCTION.md).
 */
const SECTION_PATHS: Record<string, string> = {
  home: '/',
  'how-it-works': '/comment-ca-marche',
  pricing: '/tarifs',
  about: '/a-propos',
  tracking: '/suivi',
  legal: '/mentions-legales',
  'declare-lost': '/declarer/perte',
  'declare-found': '/declarer/trouvaille',
  space: '/espace',
  'space-requests': '/espace/demandes',
  'space-matches': '/espace/pieces-retrouvees',
  'space-wallet': '/espace/argent',
  'space-withdraw': '/espace/argent/retrait',
  'space-payments': '/espace/paiements',
  'space-pay': '/espace/payer',
  'space-notifications': '/espace/notifications',
  'space-lost': '/espace/pertes',
  'space-found': '/espace/trouvailles',
  'space-account': '/espace/compte',
  'space-settings': '/espace/parametres',
  commissariat: '/commissariat',
  supervision: '/supervision',
};

/**
 * Adresses de l'application. Le service worker ne met en cache que ces pages
 * (jamais /admin ni /api, photos comprises) : la liste lui est injectée au build (vite.config.ts).
 */
export const APP_PATHS: string[] = [...new Set(Object.values(SECTION_PATHS))];

const PATH_SECTIONS = Object.fromEntries(Object.entries(SECTION_PATHS).map(([section, path]) => [path, section]));

export const pathOf = (section: string) => SECTION_PATHS[section] ?? '/';

/** Écran correspondant à une adresse ; une adresse inconnue ramène à l'accueil. */
export const sectionFromPath = (pathname: string) => {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return PATH_SECTIONS[path] ?? 'home';
};
