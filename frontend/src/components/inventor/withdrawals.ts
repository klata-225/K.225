export type WithdrawMethod = 'wave' | 'orange' | 'mtn';

export type WithdrawalStatus = 'demande' | 'paye' | 'rejete';

export interface Withdrawal {
  id: string;
  amount: number;
  method: WithdrawMethod;
  phone: string;
  /** Horodatage ISO du retrait */
  createdAt: string;
  /** Demandé (en cours de traitement), payé ou rejeté (montant rendu au solde) */
  status: WithdrawalStatus;
  rejectReason?: string;
}

export const WITHDRAW_METHODS: { id: WithdrawMethod; name: string; logo: string }[] = [
  {
    id: 'wave',
    name: 'Wave',
    logo: '/operateurs/wave.png',
  },
  {
    id: 'orange',
    name: 'Orange Money',
    logo: '/operateurs/orange.png',
  },
  {
    id: 'mtn',
    name: 'MTN MoMo',
    logo: '/operateurs/mtn.jpg',
  },
];

/** Montant minimum d'un retrait, en FCFA. */
export const MIN_WITHDRAWAL = 500;

export const methodName = (id: WithdrawMethod) => WITHDRAW_METHODS.find(m => m.id === id)?.name ?? id;
