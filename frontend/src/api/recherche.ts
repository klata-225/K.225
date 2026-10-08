/**
 * Recherche publique des pièces trouvées. KLATA ne renvoie ni le nom ni le
 * numéro de la pièce : seulement de quoi la reconnaître (type, lieu, date)
 * et l'identifiant à réclamer.
 */
import { DOCUMENT_CONFIGS } from '../data';
import { documents } from './klata';
import { dateFr } from './conversion';

export interface PieceTrouvee {
  id: string;
  /** Slug du type (cni, passport…) */
  documentTypeId: string;
  docName: string;
  place: string;
  date: string;
  /** Nom proche mais pas identique (petite faute) : à vérifier */
  approximate: boolean;
}

/** Lettres (accents compris), espaces, tirets et apostrophes : rien d'autre. */
const CARACTERES_NOM = /^[\p{L}\p{M}\s'’-]+$/u;
const LETTRE = /\p{L}/u;

/**
 * Nom tel qu'écrit sur une pièce : le nom et au moins un prénom (deux mots
 * contenant chacun une lettre), sans chiffres ni symboles. Le backend applique
 * la même règle, à la déclaration comme à la recherche.
 */
export const nomComplet = (nom: string) => {
  const propre = nom.trim();
  if (!CARACTERES_NOM.test(propre)) return false;
  return propre.split(/\s+/).filter(mot => LETTRE.test(mot)).length >= 2;
};

export const MESSAGE_NOM_INCOMPLET = "Indiquez le nom et au moins un prénom, tels qu'ils figurent sur la pièce.";

/** Lieu (naissance, perte, découverte) : 2 caractères au moins, dont une lettre. Les chiffres sont permis (« Rue 12 »). */
export const lieuValide = (lieu: string) => {
  const propre = lieu.trim();
  return propre.length >= 2 && LETTRE.test(propre);
};

export async function chercherPieces(nom: string, typeDocument?: string): Promise<PieceTrouvee[]> {
  if (!nomComplet(nom)) throw new Error(MESSAGE_NOM_INCOMPLET);
  const reponse = await documents.rechercher(nom.trim(), typeDocument);
  return reponse.resultats.map(r => ({
    id: String(r.id),
    documentTypeId: r.type_document,
    docName: DOCUMENT_CONFIGS.find(d => d.id === r.type_document)?.name ?? r.type_document,
    place: r.lieu_decouverte,
    date: dateFr(r.date_decouverte),
    approximate: Boolean(r.approchant),
  }));
}
