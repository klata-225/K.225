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

/** Le backend exige le nom complet : au moins deux mots. */
export const nomComplet = (nom: string) => nom.trim().split(/\s+/).filter(Boolean).length >= 2;

export const MESSAGE_NOM_INCOMPLET = 'Écrivez le nom et au moins un prénom, tels qu’ils figurent sur la pièce.';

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
