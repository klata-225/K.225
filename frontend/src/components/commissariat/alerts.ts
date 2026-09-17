export type Severity = 'CRITIQUE' | 'HAUTE' | 'MOYENNE';
export type AlertStatus = 'Alerte Active' | 'Recherche En Cours' | 'Localisé';

export interface UrgentRequest {
  id: string;
  documentType: string;
  ownerName: string;
  lostDate: string;
  lostPlace: string;
  urgencyReason: string;
  rewardAmount: number;
  status: AlertStatus;
  severity: Severity;
}

export const INITIAL_ALERTS: UrgentRequest[] = [
  {
    id: 'URG-773',
    documentType: 'Passeport',
    ownerName: 'Dr. Alassane Diop',
    lostDate: '16/07/2026',
    lostPlace: 'Aéroport Félix-Houphouët-Boigny, Port-Bouët',
    urgencyReason: 'Départ médical le 21 juillet.',
    rewardAmount: 25000,
    status: 'Alerte Active',
    severity: 'CRITIQUE',
  },
  {
    id: 'URG-402',
    documentType: "Carte d'identité",
    ownerName: 'Marie-Chantal Koffi',
    lostDate: '17/07/2026',
    lostPlace: 'Zone 4, Marcory',
    urgencyReason: 'Dossier de concours à déposer avant le 20 juillet.',
    rewardAmount: 10000,
    status: 'Recherche En Cours',
    severity: 'HAUTE',
  },
  {
    id: 'URG-119',
    documentType: 'Permis de conduire',
    ownerName: 'Amadou Touré',
    lostDate: '15/07/2026',
    lostPlace: 'Gare de Bassam, Treichville',
    urgencyReason: 'Chauffeur professionnel, risque de licenciement.',
    rewardAmount: 15000,
    status: 'Alerte Active',
    severity: 'HAUTE',
  },
  {
    id: 'URG-551',
    documentType: 'Carte CMU',
    ownerName: 'Bamba Lassina',
    lostDate: '14/07/2026',
    lostPlace: 'CHU de Cocody',
    urgencyReason: 'Dialyse hebdomadaire à prendre en charge.',
    rewardAmount: 5000,
    status: 'Localisé',
    severity: 'CRITIQUE',
  },
  {
    id: 'URG-208',
    documentType: 'Diplôme du baccalauréat',
    ownerName: "Evelyne N'Guessan",
    lostDate: '13/07/2026',
    lostPlace: 'Plateau, Cité administrative',
    urgencyReason: 'Inscription à une bourse universitaire.',
    rewardAmount: 20000,
    status: 'Recherche En Cours',
    severity: 'MOYENNE',
  },
];

/** Teintes pastel appliquées aux cartes d'alerte, en rotation. */
export const CARD_TINTS = [
  'bg-indigo-50/70 border-indigo-100',
  'bg-accent-50/70 border-accent-100',
  'bg-emerald-50/70 border-emerald-100',
];
