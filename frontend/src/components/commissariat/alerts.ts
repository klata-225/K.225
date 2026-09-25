export type Severity = 'CRITIQUE' | 'HAUTE' | 'MOYENNE';
export type AlertStatus = 'Alerte Active' | 'Recherche En Cours' | 'Localisé';

/** Actions sur les alertes, exécutées par l'API */
export interface AlertActions {
  onCreate: (alert: { documentType: string; ownerName: string; reason: string; severity: Severity; stolen: boolean }) => Promise<void>;
  onMarkFound: (id: string) => Promise<void>;
}

export interface UrgentRequest {
  id: string;
  /** Code affiché (URG-001), fourni par l'API */
  code?: string;
  documentType: string;
  ownerName: string;
  lostDate: string;
  lostPlace: string;
  urgencyReason: string;
  rewardAmount: number;
  status: AlertStatus;
  severity: Severity;
  /** Pièce déclarée volée : si elle est déposée au guichet, le dossier passe en litige */
  stolen?: boolean;
}

/** Teintes pastel appliquées aux cartes d'alerte, en rotation. */
export const CARD_TINTS = [
  'bg-indigo-50/70 border-indigo-100',
  'bg-accent-50/70 border-accent-100',
  'bg-emerald-50/70 border-emerald-100',
];
