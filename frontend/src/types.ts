/**
 * Types pour l'application KLATA
 */

/**
 * Position occupée dans un dossier. Ce n'est pas une propriété du compte :
 * la même personne peut avoir perdu une pièce et en avoir trouvé une autre.
 */
export type Position = 'PROPRIETAIRE' | 'INVENTEUR';

export interface User {
  id: string;
  /** Numéro vérifié par SMS : c'est l'identité du compte */
  phone: string;
  adminType?: 'litiges' | 'commissariat' | 'general';
  fullName: string;
  city: string;
  avatarUrl?: string;
  isVerified: boolean;
  /** Pièce d'identité envoyée (recto et verso) : exigée avant un retrait */
  hasIdDocument?: boolean;
  /** Pièce d'identité vérifiée par KLATA : exigée avant le premier versement */
  idVerified?: boolean;
  /** Membre de l'équipe KLATA : accès à la supervision */
  isStaff?: boolean;
  /** Version des CGU acceptée par ce compte (serveur), null si jamais */
  cguVersion?: string | null;
  /** Version des CGU en vigueur selon le serveur (absente : consentement local seulement) */
  cguCurrentVersion?: string | null;
}

export interface DocumentTypeConfig {
  id: string;
  name: string; // e.g., "Carte Nationale d'Identité (CNI)"
  icon: string; // Lucide icon name
  rewardAmount: number; // e.g., 5000 FCFA
  /** Frais de service KLATA, en FCFA */
  klataCommission: number;
  /** Récompense de la personne qui a rendu la pièce, en FCFA */
  inventorShare: number;
  /** Soutien au fonds social du commissariat, en FCFA */
  policeShare: number;
  /** Prix de la pièce dans un pack, en FCFA (absent : tarif unitaire) */
  packPrice?: number;
}

export interface DeclarationPerte {
  id: string;
  /** Vide tant que la personne n'a pas créé son compte */
  userId: string;
  /** Numéro laissé dans le formulaire : clé de rattachement au futur compte */
  ownerPhone?: string;
  documentTypeId: string;
  ownerName: string; // Name written on the document
  ownerBirthDate?: string;
  ownerBirthPlace?: string;
  documentNumber?: string; // Optional (or partial for privacy)
  lostDate: string;
  lostPlace: string;
  description?: string;
  status: 'En recherche' | 'Correspondance trouvée' | 'En vérification' | 'Double confirmation' | 'Clôturé';
  createdAt: string;
}

export interface DeclarationDecouverte {
  id: string;
  userId: string;
  /** Numéro de la personne qui a trouvé la pièce */
  finderPhone?: string;
  documentTypeId: string;
  ownerName: string; // Name written on the document
  documentNumber?: string; // Optional/hidden partials
  foundDate: string;
  foundPlace: string;
  /** Comment la pièce a été trouvée, tel que raconté par l'inventeur */
  description?: string;
  /** Recto de la pièce */
  photoUrl?: string;
  /** Verso de la pièce */
  photoVersoUrl?: string;
  isFeePaid: boolean; // Flag for the 100 FCFA fee
  status: 'En attente' | 'Matché' | 'Clôturé';
  createdAt: string;
}

export interface MatchingTransaction {
  id: string;
  lossDeclarationId: string;
  foundDeclarationId: string;
  amountEscrowed: number; // rewardAmount
  klataCommission: number;
  inventorReward: number;
  paymentStatus: 'Non payé' | 'En séquestre' | 'Libéré' | 'Remboursé';
  restitutionCode: string; // 6-digit code for physical confirmation
  isConfirmedByPerdant: boolean;
  isConfirmedByInventeur: boolean;
  createdAt: string;
  matchScore: number; // Simulated percentage of confidence
  id_matching?: string;
}

export interface Demande {
  id: string;
  foundDecId: string;
  docName: string;
  ownerName: string;
  lostPlace: string;
  lostDate: string;
  loserPhone: string;
  ownerBirthDate?: string;
  ownerBirthPlace?: string;
  /** Nom et prénoms tels qu'ils figurent sur la pièce */
  ownerLastName?: string;
  ownerFirstName?: string;
  /** Numéro du document retrouvé */
  docNumber?: string;
  /** Identité de la personne qui a trouvé la pièce, vérifiée au dépôt */
  inventeurName?: string;
  inventeurPhone?: string;
  inventeurIdNumber?: string;
  /** L'inventeur a ouvert l'accès à la photo au propriétaire présumé */
  accessGranted?: boolean;
  /** L'inventeur a refusé : ce n'est pas la même personne */
  accessRefused?: boolean;
  /** Récit de celui qui a trouvé la pièce : où et comment */
  foundDescription?: string;
  /** Récit du propriétaire : dans quelles circonstances il l'a perdue */
  lostDescription?: string;
  status: 'pending' | 'accepted' | 'declined';
  date: string;
  isPaid?: boolean;
  isConfirmedByLoser?: boolean;
  commissariatAddress?: string;
  commissariatName?: string;
  depositCode?: string;
  retrievalCode?: string;
  inventeurCode?: string;
  perdantCode?: string;
  isDeposited?: boolean;
  isReleased?: boolean;
  releasedAt?: string;
  inventeurPaidAmount?: number;
  klataFeeAmount?: number;
  /** Rendez-vous annoncé par l'inventeur pour déposer la pièce */
  plannedDepositDate?: string;
  plannedDepositDay?: string;
  plannedDepositDetail?: string;
  plannedDepositTime?: string;
  plannedDepositStation?: string;
  depositedAtDate?: string;
  depositedAtTime?: string;
  depositedAtDay?: string;
  depositDeadlineDate?: string;
  depositDeadlineDay?: string;
  receiptImage?: string;
  isCancelled?: boolean;
  cancelledAt?: string;
  isReviewedByInventeur?: boolean;
  isReviewedByLoser?: boolean;
  inventeurTestimonial?: string;
  loserTestimonial?: string;
  inventeurRating?: number;
  loserRating?: number;
  isApprovedByCommissioner?: boolean;
  commissionerVisaTime?: string;
  commissionerNotes?: string;
  validatedByAgentName?: string;
  agentSignatureText?: string;
  releasedAtDate?: string;
  releasedAtTime?: string;
  policeQrToken?: string;
  isCommissariatValidated?: boolean;
  /** Montant de la récompense fixé par KLATA (API) */
  rewardAmount?: number;
  /** Poste du rendez-vous de dépôt (identifiant API) */
  plannedDepositStationId?: string;
  /** Pack multi-documents auquel appartient le dossier */
  lotId?: string;
  /** Date limite de dépôt (ISO), pour proposer les créneaux possibles */
  depositDeadlineIso?: string;
  /** Déclaration de perte utilisée par ce dossier */
  lossId?: string;
  /** Pourboire déjà ajouté à la récompense */
  tip?: number;
}

export interface Testimonial {
  id: string;
  name: string;
  role: 'PROPRIÉTAIRE' | 'INVENTEUR';
  documentName: string;
  content: string;
  rating: number;
  date: string;
  avatarUrl?: string;
}
