/**
 * Client HTTP de l'API KLATA (/api/v1).
 *
 * - Deux sessions indépendantes : l'espace citoyen et l'espace agent de poste.
 *   Se connecter à l'un ne déconnecte pas l'autre.
 * - Jetons JWT gardés dans le navigateur ; le jeton d'accès (15 min) est
 *   renouvelé automatiquement avec le jeton de rafraîchissement sur un 401.
 *   Seul un refus du serveur (400/401) met fin à la session : une coupure
 *   réseau ou une panne serveur pendant le renouvellement la conserve.
 * - Plusieurs onglets partagent la même session (localStorage) : un
 *   renouvellement fait ailleurs est repris sans nouvel appel.
 * - Toutes les erreurs deviennent une ApiError { status, message, champs } :
 *   `message` est toujours affichable, `champs` sert aux formulaires.
 */

const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '/api/v1';

export type Espace = 'citoyen' | 'agent';

const CLES: Record<Espace, string> = {
  citoyen: 'klata.jetons',
  agent: 'klata.jetons.agent',
};

export interface Jetons {
  access: string;
  refresh: string;
}

export class ApiError extends Error {
  status: number;
  champs: Record<string, string[]>;

  constructor(status: number, message: string, champs: Record<string, string[]> = {}) {
    super(message);
    this.status = status;
    this.champs = champs;
  }

  /** Premier message d'un champ, pour l'afficher sous l'input correspondant. */
  champ(nom: string): string | undefined {
    return this.champs[nom]?.[0];
  }
}

// ---------------------------------------------------------------- jetons

/**
 * Jetons enregistrés dans le navigateur : null si la session est absente,
 * undefined si le stockage est indisponible (navigation privée stricte).
 */
const lireStockage = (espace: Espace): Jetons | null | undefined => {
  try {
    const brut = localStorage.getItem(CLES[espace]);
    if (!brut) return null;
    const jetons = JSON.parse(brut) as Partial<Jetons>;
    return typeof jetons?.access === 'string' && typeof jetons?.refresh === 'string' ? (jetons as Jetons) : null;
  } catch {
    return undefined;
  }
};

const lireJetons = (espace: Espace): Jetons | null => lireStockage(espace) ?? null;

const jetonsEnMemoire: Record<Espace, Jetons | null> = {
  citoyen: lireJetons('citoyen'),
  agent: lireJetons('agent'),
};

// Ancienne version : une seule session, marquée « agent » à part
try {
  if (localStorage.getItem('klata.espace') === 'agent') {
    localStorage.removeItem(CLES.citoyen);
    jetonsEnMemoire.citoyen = null;
  }
  localStorage.removeItem('klata.espace');
} catch {
  // Stockage indisponible
}

export const enregistrerJetons = (jetons: Jetons | null, espace: Espace = 'citoyen') => {
  try {
    if (jetons) localStorage.setItem(CLES[espace], JSON.stringify(jetons));
    else localStorage.removeItem(CLES[espace]);
  } catch {
    // Stockage indisponible (navigation privée) : la session dure le temps de l'onglet
  }
  jetonsEnMemoire[espace] = jetons;
};

export const estConnecte = (espace: Espace = 'citoyen') => jetonsEnMemoire[espace] !== null;
export const jetonRefresh = (espace: Espace = 'citoyen') => jetonsEnMemoire[espace]?.refresh ?? null;

/** Appelé quand une session est perdue (refresh refusé) : l'application déconnecte cet espace. */
let surSessionExpiree: ((espace: Espace) => void) | null = null;
export const quandSessionExpiree = (rappel: (espace: Espace) => void) => {
  surSessionExpiree = rappel;
};

/**
 * Plusieurs onglets : une connexion ou une déconnexion faite dans un autre
 * onglet est suivie ici (`connecte` : état de la session après le changement).
 * Un simple renouvellement des jetons par l'autre onglet est repris en silence.
 */
type ChangementSession = (espace: Espace, connecte: boolean) => void;
let surChangementSession: ChangementSession | null = null;
export const quandSessionChangeAilleurs = (rappel: ChangementSession) => {
  surChangementSession = rappel;
};

if (typeof window !== 'undefined') {
  window.addEventListener('storage', evenement => {
    // localStorage.clear() dans un autre onglet : key === null
    (Object.keys(CLES) as Espace[])
      .filter(espace => evenement.key === null || evenement.key === CLES[espace])
      .forEach(espace => {
        const avant = jetonsEnMemoire[espace];
        const apres = lireJetons(espace);
        jetonsEnMemoire[espace] = apres;
        if (!avant === !apres) return; // renouvellement : les nouveaux jetons suffisent
        surChangementSession?.(espace, apres !== null);
      });
  });
}

/**
 * Résultat d'un renouvellement :
 * - 'ok' : nouveaux jetons en mémoire ;
 * - 'expiree' : le serveur refuse le jeton de rafraîchissement (400/401), ou un
 *   autre onglet s'est déconnecté ;
 * - 'reseau' : réseau coupé ou serveur indisponible : la session est gardée.
 */
type Renouvellement = 'ok' | 'expiree' | 'reseau';

const rafraichissementEnCours: Record<Espace, Promise<Renouvellement> | null> = { citoyen: null, agent: null };

/**
 * Renouvelle le jeton d'accès refusé `accesRefuse`. Les appels concurrents d'un
 * même onglet partagent le même renouvellement ; si un autre onglet a déjà
 * renouvelé la session, ses jetons sont repris sans appel au serveur.
 */
const rafraichir = (espace: Espace, accesRefuse: string): Promise<Renouvellement> => {
  const enCours = rafraichissementEnCours[espace];
  if (enCours) return enCours;

  const tache = (async (): Promise<Renouvellement> => {
    // 1. Un autre onglet a-t-il déjà renouvelé (ou fermé) la session ?
    const stockes = lireStockage(espace);
    if (stockes === null) return 'expiree';
    if (stockes && stockes.access !== accesRefuse) {
      jetonsEnMemoire[espace] = stockes;
      return 'ok';
    }
    const jetons = stockes ?? jetonsEnMemoire[espace];
    if (!jetons) return 'expiree';
    // Stockage indisponible : un renouvellement de cet onglet a pu aboutir entre-temps
    if (jetons.access !== accesRefuse) return 'ok';

    // 2. Renouvellement auprès du serveur
    let reponse: Response;
    try {
      reponse = await fetch(`${BASE}/compte/token/refresh/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ refresh: jetons.refresh }),
      });
    } catch {
      return 'reseau';
    }

    if (reponse.ok) {
      try {
        const corps = (await reponse.json()) as Partial<Jetons>;
        if (!corps.access) return 'reseau';
        enregistrerJetons({ access: corps.access, refresh: corps.refresh ?? jetons.refresh }, espace);
        return 'ok';
      } catch {
        return 'reseau';
      }
    }

    if (reponse.status === 400 || reponse.status === 401) {
      // Course entre onglets : l'autre a renouvelé pendant ce temps (rotation du jeton)
      const apres = lireStockage(espace);
      if (apres && apres.refresh !== jetons.refresh) {
        jetonsEnMemoire[espace] = apres;
        return 'ok';
      }
      return 'expiree';
    }

    // 5xx, 429, proxy indisponible… : la session reste valable
    return 'reseau';
  })().finally(() => {
    rafraichissementEnCours[espace] = null;
  });

  rafraichissementEnCours[espace] = tache;
  return tache;
};

/** Message affiché quand le renouvellement n'a pas pu joindre le serveur (session conservée). */
export const MESSAGE_CONNEXION_IMPOSSIBLE = 'Connexion impossible, réessayez.';

// ---------------------------------------------------------------- requêtes

type Corps = Record<string, unknown> | FormData | undefined;

export interface Options {
  /** false : n'envoie pas le jeton (routes publiques) */
  auth?: boolean;
  /** Session utilisée : citoyen par défaut, agent pour le guichet */
  espace?: Espace;
}

const versErreur = async (reponse: Response): Promise<ApiError> => {
  let corps: { erreur?: string; champs?: Record<string, string[]>; detail?: string } = {};
  try {
    corps = await reponse.json();
  } catch {
    // Réponse sans JSON (erreur serveur, proxy indisponible)
  }
  const message =
    corps.erreur ??
    corps.detail ??
    (reponse.status >= 500
      ? 'Le service est momentanément indisponible. Réessayez dans un instant.'
      : 'La demande n’a pas pu aboutir.');
  return new ApiError(reponse.status, message, corps.champs ?? {});
};

async function envoyer<T>(methode: string, chemin: string, corps?: Corps, options: Options = {}, dejaRafraichi = false): Promise<T> {
  const espace = options.espace ?? 'citoyen';
  const jetons = jetonsEnMemoire[espace];
  const entetes: Record<string, string> = { Accept: 'application/json' };
  const avecJeton = options.auth !== false && jetons !== null;
  if (avecJeton) entetes.Authorization = `Bearer ${jetons!.access}`;
  if (corps !== undefined && !(corps instanceof FormData)) entetes['Content-Type'] = 'application/json';

  let reponse: Response;
  try {
    reponse = await fetch(`${BASE}${chemin}`, {
      method: methode,
      headers: entetes,
      body: corps === undefined ? undefined : corps instanceof FormData ? corps : JSON.stringify(corps),
    });
  } catch {
    throw new ApiError(0, 'Impossible de joindre KLATA. Vérifiez votre connexion internet.');
  }

  if (reponse.status === 401 && avecJeton && !dejaRafraichi) {
    const resultat = await rafraichir(espace, jetons!.access);
    if (resultat === 'ok') return envoyer<T>(methode, chemin, corps, options, true);
    // Réseau coupé ou serveur indisponible : la session est gardée, la personne réessaiera
    if (resultat === 'reseau') throw new ApiError(0, MESSAGE_CONNEXION_IMPOSSIBLE);
    // Session réellement expirée (une seule fois, même si plusieurs appels échouent ensemble)
    if (jetonsEnMemoire[espace] !== null) {
      enregistrerJetons(null, espace);
      surSessionExpiree?.(espace);
    }
  }
  if (!reponse.ok) throw await versErreur(reponse);
  if (reponse.status === 204) return undefined as T;
  return (await reponse.json()) as T;
}

export const api = {
  get: <T>(chemin: string, options?: Options) => envoyer<T>('GET', chemin, undefined, options),
  post: <T>(chemin: string, corps?: Corps, options?: Options) => envoyer<T>('POST', chemin, corps ?? {}, options),
  patch: <T>(chemin: string, corps: Corps, options?: Options) => envoyer<T>('PATCH', chemin, corps, options),
  delete: <T>(chemin: string, options?: Options) => envoyer<T>('DELETE', chemin, undefined, options),
};

/** Liste paginée de DRF : { count, next, previous, results }. */
export interface Page<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

/** Récupère toutes les pages d'une liste (listes personnelles, de taille modeste). */
export async function toutesLesPages<T>(chemin: string, options?: Options): Promise<T[]> {
  const resultats: T[] = [];
  let page = 1;
  // Garde-fou : 50 pages de 20 éléments
  while (page <= 50) {
    const separateur = chemin.includes('?') ? '&' : '?';
    const reponse = await api.get<Page<T>>(`${chemin}${separateur}page=${page}`, options);
    resultats.push(...reponse.results);
    if (!reponse.next) break;
    page += 1;
  }
  return resultats;
}

/** Transforme une image en data URL (aperçu du formulaire) en fichier à envoyer. */
export function dataUrlVersFichier(dataUrl: string, nom: string): File | null {
  const correspondance = /^data:([^;]+);base64,(.*)$/.exec(dataUrl);
  if (!correspondance) return null;
  const [, type, base64] = correspondance;
  const octets = atob(base64);
  const tableau = new Uint8Array(octets.length);
  for (let i = 0; i < octets.length; i += 1) tableau[i] = octets.charCodeAt(i);
  const extension = type.split('/')[1] ?? 'jpg';
  return new File([tableau], `${nom}.${extension}`, { type });
}
