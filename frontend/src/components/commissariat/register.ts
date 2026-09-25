export type DepositStatus = 'en_garde' | 'restituee' | 'litige' | 'transferee';

export const DEPOSIT_STATUS_LABELS: Record<DepositStatus, string> = {
  en_garde: 'En garde',
  restituee: 'Restituée',
  litige: 'En litige',
  transferee: "Transférée à l'administration",
};

export interface DepositRecord {
  id: string;
  /** Code de dépôt (DEP) : le code de retrait reste connu du seul propriétaire */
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
  /** Photo de la pièce prise au dépôt */
  photoUrl?: string;
}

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
