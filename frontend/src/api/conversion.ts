/**
 * Conversion entre les données de l'API (snake_case) et les types utilisés
 * par les écrans (types.ts). Les écrans restent inchangés : seule la source
 * des données change.
 */
import { DeclarationDecouverte, DeclarationPerte, Demande, Testimonial, User } from '../types';
import { DepositRecord } from '../components/commissariat/register';
import { UrgentRequest } from '../components/commissariat/alerts';
import { PoliceStation, StationOption } from '../components/commissariat/stations';
import { Withdrawal } from '../components/inventor/withdrawals';
import {
  ApiAlerte,
  ApiCompte,
  ApiDecouverte,
  ApiDepot,
  ApiDossier,
  ApiPerte,
  ApiPoste,
  ApiRetrait,
  ApiTemoignage,
  StatutDecouverte,
  StatutPerte,
} from './types';

// ---------------------------------------------------------------- dates

/** '2026-09-25' ou '2026-09-25T10:00:00Z' -> '25/09/2026' */
export const dateFr = (iso?: string | null) => (iso ? new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString('fr-FR') : '');

/** '2026-09-25T10:00:00Z' -> '10:00' */
export const heureFr = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '';

/** '25/09/2026' -> '2026-09-25' */
export const dateIso = (fr: string) => {
  const [jour, mois, annee] = fr.split('/');
  return annee && mois && jour ? `${annee}-${mois.padStart(2, '0')}-${jour.padStart(2, '0')}` : fr;
};

/** « Jeudi 24 septembre » */
const jourLong = (iso?: string | null) => {
  if (!iso) return '';
  const texte = new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return texte.charAt(0).toUpperCase() + texte.slice(1);
};

const montant = (valeur?: string | number | null) => Math.round(Number(valeur ?? 0));

// ---------------------------------------------------------------- compte

/** « 07 01 02 03 04 », « +225 0701020304 »… -> « +2250701020304 » (format attendu par l'API). */
export const telephoneApi = (saisie: string) => {
  const chiffres = saisie.replace(/\D/g, '');
  if (chiffres.length === 10) return `+225${chiffres}`;
  if (chiffres.length === 13 && chiffres.startsWith('225')) return `+${chiffres}`;
  return saisie.trim();
};

/** Le numéro saisi est-il un numéro ivoirien complet ? */
export const telephoneValide = (saisie: string) => /^\+225\d{10}$/.test(telephoneApi(saisie));

export const versUtilisateur = (compte: ApiCompte): User => ({
  id: String(compte.id),
  phone: compte.telephone,
  fullName: compte.nom_complet || compte.telephone,
  city: compte.ville,
  isVerified: compte.is_verified,
  hasIdDocument: Boolean(compte.piece_identite_recto && compte.piece_identite_verso),
  idVerified: compte.identite_verifiee,
  isStaff: compte.is_staff,
  cguVersion: compte.cgu_version ?? null,
  cguCurrentVersion: compte.cgu_version_courante ?? null,
});

// ---------------------------------------------------------------- déclarations

const STATUTS_PERTE: Record<StatutPerte, DeclarationPerte['status']> = {
  en_recherche: 'En recherche',
  match_trouve: 'Correspondance trouvée',
  en_verification: 'En vérification',
  confirme: 'Double confirmation',
  cloture: 'Clôturé',
};

const STATUTS_DECOUVERTE: Record<StatutDecouverte, DeclarationDecouverte['status']> = {
  en_attente: 'En attente',
  matche: 'Matché',
  cloture: 'Clôturé',
};

export const versPerte = (perte: ApiPerte): DeclarationPerte => ({
  id: String(perte.id),
  userId: perte.perdant ? String(perte.perdant) : '',
  ownerPhone: perte.telephone_contact,
  documentTypeId: perte.type_document_detail.slug,
  ownerName: perte.nom_proprietaire,
  ownerBirthDate: perte.date_naissance ?? undefined,
  ownerBirthPlace: perte.lieu_naissance || undefined,
  documentNumber: perte.numero_document || undefined,
  lostDate: perte.date_perte,
  lostPlace: perte.lieu_perte,
  description: perte.description_perte || undefined,
  status: STATUTS_PERTE[perte.statut],
  createdAt: perte.created_at,
});

export const versDecouverte = (decouverte: ApiDecouverte, telephone?: string): DeclarationDecouverte => ({
  id: String(decouverte.id),
  userId: String(decouverte.inventeur),
  finderPhone: telephone,
  documentTypeId: decouverte.type_document_detail.slug,
  ownerName: decouverte.nom_sur_document,
  documentNumber: decouverte.numero_document || undefined,
  foundDate: decouverte.date_decouverte,
  foundPlace: decouverte.lieu_decouverte,
  description: decouverte.description || undefined,
  photoUrl: decouverte.photo_document ?? undefined,
  photoVersoUrl: decouverte.photo_document_verso ?? undefined,
  isFeePaid: decouverte.frais_payes,
  status: STATUTS_DECOUVERTE[decouverte.statut],
  createdAt: decouverte.created_at,
});

/**
 * La pièce vue depuis un dossier : pour le propriétaire, elle n'est pas dans
 * ses propres déclarations, mais les écrans la cherchent dans la même liste.
 */
/** Libellé du type renvoyé dans les dossiers -> identifiant utilisé par les écrans */
export const SLUG_PAR_LIBELLE: Record<string, string> = {
  "Carte Nationale d'Identité": 'cni',
  Passeport: 'passport',
  'Permis de conduire': 'license',
  'Carte bancaire': 'bank-card',
  "Attestation d'identité": 'attestation',
  'Carte grise': 'carte-grise',
};

export const decouverteDuDossier = (dossier: ApiDossier, slugParNom: Record<string, string> = SLUG_PAR_LIBELLE): DeclarationDecouverte | null => {
  const detail = dossier.declaration_decouverte_detail;
  if (!detail) return null;
  return {
    id: String(detail.id),
    userId: '',
    documentTypeId: slugParNom[detail.type_document] ?? detail.type_document,
    ownerName: detail.nom_sur_document ?? dossier.declaration_perte_detail?.nom_proprietaire ?? '',
    documentNumber: detail.numero_document || undefined,
    foundDate: detail.date_decouverte,
    foundPlace: detail.lieu_decouverte,
    description: detail.description || undefined,
    photoUrl: detail.photo_document ?? undefined,
    photoVersoUrl: detail.photo_document_verso ?? undefined,
    isFeePaid: true,
    status: STATUTS_DECOUVERTE[detail.statut],
    createdAt: dossier.created_at,
  };
};

// ---------------------------------------------------------------- dossiers

const STATUTS_ACCES: Record<ApiDossier['statut_acces'], Demande['status']> = {
  demande: 'pending',
  accorde: 'accepted',
  refuse: 'declined',
};

/**
 * Dossier de l'API -> « Demande » des écrans. Les écrans situent l'utilisateur
 * par son numéro (loserPhone / inventeurPhone) : l'API donne directement son
 * rôle, on place donc son numéro du bon côté (jamais celui de l'autre partie).
 */
export const versDemande = (dossier: ApiDossier, utilisateur: User): Demande => {
  const perte = dossier.declaration_perte_detail;
  const decouverte = dossier.declaration_decouverte_detail;
  const proprietaire = dossier.role === 'perdant';
  const paye = dossier.statut === 'en_sequestre' || dossier.statut === 'libere';
  const rdv = dossier.rendez_vous;
  const depot = dossier.depot;

  return {
    id: String(dossier.id),
    foundDecId: decouverte ? String(decouverte.id) : '',
    docName: decouverte?.type_document ?? perte?.type_document ?? 'Document',
    ownerName: perte?.nom_proprietaire ?? decouverte?.nom_sur_document ?? '',
    ownerBirthDate: perte?.date_naissance ? dateFr(perte.date_naissance) : undefined,
    ownerBirthPlace: perte?.lieu_naissance || undefined,
    docNumber: decouverte?.numero_document || undefined,
    lostPlace: perte?.lieu_perte ?? decouverte?.lieu_decouverte ?? '',
    lostDate: dateFr(perte?.date_perte ?? decouverte?.date_decouverte),
    lostDescription: perte?.description_perte || undefined,
    foundDescription: decouverte?.description || undefined,
    loserPhone: proprietaire ? utilisateur.phone : '',
    inventeurPhone: dossier.role === 'inventeur' ? utilisateur.phone : '',
    status: STATUTS_ACCES[dossier.statut_acces],
    accessGranted: dossier.statut_acces === 'accorde',
    accessRefused: dossier.statut_acces === 'refuse',
    date: dateFr(dossier.created_at),
    isPaid: paye,
    isConfirmedByLoser: paye,
    rewardAmount: montant(dossier.montant_recompense),
    inventeurPaidAmount: montant(dossier.montant_inventeur),
    klataFeeAmount: montant(dossier.commission_klata),
    inventeurCode: dossier.code_depot ?? undefined,
    depositCode: dossier.code_depot ?? undefined,
    perdantCode: dossier.code_retrait ?? undefined,
    retrievalCode: dossier.code_retrait ?? undefined,
    depositDeadlineDate: dateFr(dossier.date_limite_depot) || undefined,
    depositDeadlineIso: dossier.date_limite_depot ?? undefined,
    lossId: dossier.declaration_perte ? String(dossier.declaration_perte) : undefined,
    depositDeadlineDay: dossier.date_limite_depot ? `${jourLong(dossier.date_limite_depot)} à ${heureFr(dossier.date_limite_depot)}` : undefined,
    plannedDepositDate: rdv ? dateFr(rdv.date) : undefined,
    plannedDepositDay: rdv ? jourLong(rdv.date) : undefined,
    plannedDepositTime: rdv ? heureFr(rdv.date) : undefined,
    plannedDepositStation: rdv?.commissariat,
    plannedDepositStationId: rdv ? String(rdv.commissariat_id) : undefined,
    commissariatName: depot?.commissariat ?? rdv?.commissariat,
    commissariatAddress: depot?.adresse ?? rdv?.adresse,
    isDeposited: depot !== null,
    depositedAtDate: depot ? dateFr(depot.date_depot) : undefined,
    depositedAtTime: depot ? heureFr(depot.date_depot) : undefined,
    isReleased: dossier.statut === 'libere',
    releasedAt: dossier.date_liberation ? `${dateFr(dossier.date_liberation)} à ${heureFr(dossier.date_liberation)}` : undefined,
    releasedAtDate: dateFr(dossier.date_liberation) || undefined,
    releasedAtTime: heureFr(dossier.date_liberation) || undefined,
    isCancelled: dossier.statut === 'rembourse',
    isReviewedByLoser: proprietaire && dossier.temoignage_laisse,
    isReviewedByInventeur: !proprietaire && dossier.temoignage_laisse,
    lotId: dossier.lot ? String(dossier.lot) : undefined,
    tip: montant(dossier.pourboire) || undefined,
  };
};

// ---------------------------------------------------------------- argent

export const versRetrait = (retrait: ApiRetrait): Withdrawal => ({
  id: String(retrait.id),
  amount: montant(retrait.montant),
  method: retrait.operateur,
  phone: retrait.telephone,
  createdAt: retrait.created_at,
  status: retrait.statut,
  rejectReason: retrait.motif_rejet || undefined,
});

// ---------------------------------------------------------------- témoignages

export const versTemoignage = (temoignage: ApiTemoignage): Testimonial => ({
  id: String(temoignage.id),
  name: temoignage.nom,
  role: temoignage.role === 'PROPRIETAIRE' ? 'PROPRIÉTAIRE' : 'INVENTEUR',
  documentName: temoignage.type_document ?? 'Document',
  content: temoignage.texte,
  rating: temoignage.note,
  date: dateFr(temoignage.created_at),
});

// ---------------------------------------------------------------- commissariat

export const versPoste = (poste: ApiPoste): StationOption => ({
  id: String(poste.id),
  name: poste.libelle,
  address: poste.adresse || poste.quartier,
  openWeekend: poste.ouvert_weekend,
  city: poste.ville,
});

/** Fiche complète d'un poste (annuaire du commissariat). */
export const versFichePoste = (poste: ApiPoste): PoliceStation => ({
  id: poste.code,
  nom: poste.nom,
  commune: poste.commune ?? poste.ville,
  adresse: poste.adresse || poste.quartier,
  telephone: poste.telephone,
  horairesSemaine: poste.horaires_semaine,
  horairesWeekEnd: poste.ouvert_weekend ? poste.horaires_weekend : 'Fermé',
  ouvert: poste.ouvert,
});

const ETATS: Record<ApiDepot['etat_piece'], string> = {
  bon: 'Bon état',
  abime: 'Légèrement abîmée',
  tres_abime: 'Très abîmée',
};

export const ETAT_VERS_API: Record<string, ApiDepot['etat_piece']> = {
  'Bon état': 'bon',
  'Légèrement abîmée': 'abime',
  'Très abîmée': 'tres_abime',
};

export const versDepot = (depot: ApiDepot): DepositRecord => ({
  id: String(depot.id),
  // L'agent ne voit jamais le code de retrait : le registre affiche le code de dépôt
  code: depot.code_depot,
  docType: depot.type_document,
  docNumber: depot.numero_document,
  // Les deux noms peuvent manquer selon le dossier : l'un remplace l'autre
  ownerName: depot.nom_proprietaire || depot.nom_sur_document || '',
  nameOnDocument: depot.nom_sur_document || '',
  foundPlace: depot.lieu_decouverte || '',
  foundDate: depot.date_decouverte || '',
  condition: ETATS[depot.etat_piece] ?? depot.etat_piece_libelle,
  depositorName: depot.deposant_nom,
  depositorPhone: depot.deposant_telephone,
  depositedAt: depot.date_depot,
  agent: depot.agent_depot,
  status: depot.statut,
  photoUrl: depot.photo_depot ?? undefined,
  retrievedAt: depot.date_restitution ?? undefined,
});

const STATUTS_ALERTE: Record<ApiAlerte['statut'], UrgentRequest['status']> = {
  active: 'Alerte Active',
  en_cours: 'Recherche En Cours',
  localise: 'Localisé',
};

export const versAlerte = (alerte: ApiAlerte): UrgentRequest => ({
  id: String(alerte.id),
  code: alerte.code,
  documentType: alerte.type_document,
  ownerName: alerte.nom_proprietaire,
  lostDate: dateFr(alerte.date_perte),
  lostPlace: alerte.lieu_perte || 'Non précisé',
  urgencyReason: alerte.motif,
  rewardAmount: alerte.recompense,
  status: STATUTS_ALERTE[alerte.statut],
  severity: alerte.gravite,
  stolen: alerte.est_vol,
});
