/**
 * Client HTTP de l'API KLATA (/api/v1).
 *
 * - Jetons JWT gardés dans le navigateur ; le jeton d'accès (15 min) est
 *   renouvelé automatiquement avec le jeton de rafraîchissement sur un 401.
 * - Toutes les erreurs deviennent une ApiError { status, message, champs } :
 *   `message` est toujours affichable, `champs` sert aux formulaires.
 */

const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '/api/v1';
const CLE_JETONS = 'klata.jetons';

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

const lireJetons = (): Jetons | null => {
  try {
    const brut = localStorage.getItem(CLE_JETONS);
    return brut ? (JSON.parse(brut) as Jetons) : null;
  } catch {
    return null;
  }
};

export const enregistrerJetons = (jetons: Jetons | null) => {
  try {
    if (jetons) localStorage.setItem(CLE_JETONS, JSON.stringify(jetons));
    else localStorage.removeItem(CLE_JETONS);
  } catch {
    // Stockage indisponible (navigation privée) : la session dure le temps de l'onglet
  }
  jetonsEnMemoire = jetons;
};

let jetonsEnMemoire: Jetons | null = lireJetons();

export const estConnecte = () => jetonsEnMemoire !== null;
export const jetonRefresh = () => jetonsEnMemoire?.refresh ?? null;

/** Appelé quand la session est perdue (refresh expiré) : l'application se déconnecte. */
let surSessionExpiree: (() => void) | null = null;
export const quandSessionExpiree = (rappel: () => void) => {
  surSessionExpiree = rappel;
};

let rafraichissementEnCours: Promise<boolean> | null = null;

const rafraichir = (): Promise<boolean> => {
  if (!jetonsEnMemoire) return Promise.resolve(false);
  if (!rafraichissementEnCours) {
    const refresh = jetonsEnMemoire.refresh;
    rafraichissementEnCours = fetch(`${BASE}/compte/token/refresh/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh }),
    })
      .then(async reponse => {
        if (!reponse.ok) return false;
        const corps = (await reponse.json()) as Partial<Jetons>;
        enregistrerJetons({ access: corps.access!, refresh: corps.refresh ?? refresh });
        return true;
      })
      .catch(() => false)
      .finally(() => {
        rafraichissementEnCours = null;
      });
  }
  return rafraichissementEnCours;
};

// ---------------------------------------------------------------- requêtes

type Corps = Record<string, unknown> | FormData | undefined;

interface Options {
  /** false : n'envoie pas le jeton (routes publiques) */
  auth?: boolean;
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
  const entetes: Record<string, string> = { Accept: 'application/json' };
  const avecJeton = options.auth !== false && jetonsEnMemoire;
  if (avecJeton) entetes.Authorization = `Bearer ${jetonsEnMemoire!.access}`;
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
    if (await rafraichir()) return envoyer<T>(methode, chemin, corps, options, true);
    enregistrerJetons(null);
    surSessionExpiree?.();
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
export async function toutesLesPages<T>(chemin: string): Promise<T[]> {
  const resultats: T[] = [];
  let page = 1;
  // Garde-fou : 50 pages de 20 éléments
  while (page <= 50) {
    const separateur = chemin.includes('?') ? '&' : '?';
    const reponse = await api.get<Page<T>>(`${chemin}${separateur}page=${page}`);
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
