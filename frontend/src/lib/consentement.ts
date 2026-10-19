/**
 * Consentement aux CGU.
 *
 * - Visiteur : l'acceptation est gardée dans le navigateur (bandeau).
 * - Connecté : elle est enregistrée sur le serveur (POST /compte/consentement/),
 *   qui fait foi. Une acceptation locale faite pour la version en vigueur est
 *   envoyée à la connexion ; sinon l'accord est redemandé. Il l'est aussi quand
 *   la version acceptée par le compte n'est plus la version en vigueur.
 */

/**
 * Version des CGU affichées par cette application (page légale). Elle doit
 * être identique à CGU_VERSION du backend (settings.CGU_VERSION), sinon l'accord
 * donné en visiteur ne peut pas être transmis à la connexion.
 */
export const CGU_VERSION = '2026-10';
/** Version affichée avant l'enregistrement du numéro de version dans le navigateur */
const VERSION_ANCIENNE = '2.4';

const CLE = 'klata_cgu_accepted';
const CLE_DATE = 'klata_cgu_accepted_date';
const CLE_VERSION = 'klata_cgu_accepted_version';

/**
 * Version acceptée dans ce navigateur, ou null. Une ancienne acceptation sans
 * version enregistrée vaut pour la version affichée à l'époque (2.4).
 */
export const versionAccepteeLocalement = (): string | null => {
  try {
    if (localStorage.getItem(CLE) !== 'true') return null;
    return localStorage.getItem(CLE_VERSION) || VERSION_ANCIENNE;
  } catch {
    return null;
  }
};

export const enregistrerAcceptationLocale = (version: string = CGU_VERSION) => {
  try {
    localStorage.setItem(CLE, 'true');
    localStorage.setItem(CLE_DATE, new Date().toISOString());
    localStorage.setItem(CLE_VERSION, version);
  } catch {
    // Stockage indisponible : l'acceptation vaut pour la session
  }
};

/**
 * État du consentement d'un compte :
 * - 'ok' : version en vigueur acceptée (ou backend sans gestion du consentement) ;
 * - 'manquant' : jamais accepté sur le serveur ;
 * - 'perime' : une version antérieure a été acceptée.
 */
export type EtatConsentement = 'ok' | 'manquant' | 'perime';

export const etatConsentement = (acceptee?: string | null, courante?: string | null): EtatConsentement => {
  if (!courante) return 'ok';
  if (acceptee === courante) return 'ok';
  return acceptee ? 'perime' : 'manquant';
};
