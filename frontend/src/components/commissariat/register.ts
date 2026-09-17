export type DepositStatus = 'en_garde' | 'restituee';

export interface DepositRecord {
  id: string;
  /** Code remis au déposant, sert aussi au retrait */
  code: string;
  docType: string;
  docNumber: string;
  ownerName: string;
  foundPlace: string;
  foundDate: string;
  condition: string;
  depositorName: string;
  depositorPhone: string;
  /** Horodatage du dépôt au guichet */
  depositedAt: string;
  agent: string;
  status: DepositStatus;
  retrievedAt?: string;
}

const iso = (daysAgo: number, hour: number, minute = 0) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};

export const INITIAL_DEPOSITS: DepositRecord[] = [
  {
    id: 'dep-1',
    code: '884129',
    docType: 'CNI',
    docNumber: 'CI0092482',
    ownerName: 'Kouamé Konan Yao',
    foundPlace: 'Plateau, près de la gare Sotra',
    foundDate: '2026-09-16',
    condition: 'Bon état',
    depositorName: 'Amadou Diallo',
    depositorPhone: '07 45 21 11 89',
    depositedAt: iso(0, 9, 20),
    agent: 'Koffi Tyson',
    status: 'en_garde',
  },
  {
    id: 'dep-2',
    code: '730114',
    docType: 'Permis de conduire',
    docNumber: 'CI-07-98442',
    ownerName: 'Koffi Konan Jean-Pierre',
    foundPlace: 'Gare de Bassam, Treichville',
    foundDate: '2026-09-15',
    condition: 'Légèrement abîmée',
    depositorName: 'Awa Coulibaly',
    depositorPhone: '05 89 24 42 22',
    depositedAt: iso(0, 8, 5),
    agent: 'Koffi Tyson',
    status: 'en_garde',
  },
  {
    id: 'dep-3',
    code: '551028',
    docType: 'Passeport',
    docNumber: 'AA0095842',
    ownerName: 'Aicha Kone',
    foundPlace: 'Aéroport Félix-Houphouët-Boigny',
    foundDate: '2026-09-14',
    condition: 'Bon état',
    depositorName: 'Yao Kouassi Stéphane',
    depositorPhone: '07 12 34 56 78',
    depositedAt: iso(1, 16, 40),
    agent: 'Mariam Diallo',
    status: 'en_garde',
  },
  {
    id: 'dep-4',
    code: '402776',
    docType: 'Carte bancaire',
    docNumber: '4321',
    ownerName: 'Marie-Chantal Koffi',
    foundPlace: 'Zone 4, Marcory',
    foundDate: '2026-09-12',
    condition: 'Bon état',
    depositorName: 'Bamba Lassina',
    depositorPhone: '01 02 03 04 05',
    depositedAt: iso(2, 11, 15),
    agent: 'Koffi Tyson',
    status: 'restituee',
    retrievedAt: iso(1, 10, 30),
  },
  {
    id: 'dep-5',
    code: '219845',
    docType: 'Carte CMU',
    docNumber: 'CMU-88421',
    ownerName: 'Evelyne N’Guessan',
    foundPlace: 'CHU de Cocody',
    foundDate: '2026-09-10',
    condition: 'Très abîmée',
    depositorName: 'Jenniffer Jane',
    depositorPhone: '07 88 99 10 11',
    depositedAt: iso(4, 14, 0),
    agent: 'Mariam Diallo',
    status: 'restituee',
    retrievedAt: iso(3, 9, 45),
  },
];

export const formatDateTime = (isoString: string) =>
  new Date(isoString).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export const formatTime = (isoString: string) => new Date(isoString).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

export const isToday = (isoString: string) => new Date(isoString).toDateString() === new Date().toDateString();

/** Recherche sur le code, le nom, le numéro de pièce ou le déposant. */
export const matchesQuery = (d: DepositRecord, query: string) => {
  const q = query.toLowerCase().trim();
  if (!q) return true;
  return [d.code, d.ownerName, d.docNumber, d.docType, d.depositorName, d.foundPlace].some(v => v.toLowerCase().includes(q));
};
