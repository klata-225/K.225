/**
 * Types pour l'application KLATA
 */

export type Role = 'INVENTEUR' | 'PERDANT';

export interface User {
  id: string;
  phone: string;
  role: Role;
  adminType?: 'litiges' | 'commissariat' | 'general';
  fullName: string;
  city: string;
  avatarUrl?: string;
  isVerified: boolean;
}

export interface DocumentTypeConfig {
  id: string;
  name: string; // e.g., "Carte Nationale d'Identité (CNI)"
  icon: string; // Lucide icon name
  rewardAmount: number; // e.g., 5000 FCFA
  klataCommission: number; // e.g., 1500 FCFA
  inventorShare: number; // e.g., 3500 FCFA
}

export interface DeclarationPerte {
  id: string;
  userId: string;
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
  documentTypeId: string;
  ownerName: string; // Name written on the document
  documentNumber?: string; // Optional/hidden partials
  foundDate: string;
  foundPlace: string;
  /** Comment la pièce a été trouvée, tel que raconté par l'inventeur */
  description?: string;
  photoUrl?: string;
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
