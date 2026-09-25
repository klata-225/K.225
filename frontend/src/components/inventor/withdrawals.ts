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
    logo: 'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/bf/f9/f8/bff9f874-954a-58f8-bca4-d62f84b609c1/AppIcon-0-0-1x_U007emarketing-0-5-0-85-220.png/230x0w.webp',
  },
  {
    id: 'orange',
    name: 'Orange Money',
    logo: 'https://is1-ssl.mzstatic.com/image/thumb/Purple122/v4/64/00/ec/6400ec52-c67d-9bc7-e325-18ffdf294bf8/AppIcon-0-0-1x_U007emarketing-0-0-0-7-0-0-sRGB-0-0-0-GLES2_U002c0-512MB-85-220-0-0.png/230x0w.webp',
  },
  {
    id: 'mtn',
    name: 'MTN MoMo',
    logo: 'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/4a/da/81/4ada818d-69b7-ea26-8090-e5bf3a71b315/AppIcon_User-0-1x_U007emarketing-0-10-0-85-220.png/230x0w.webp',
  },
];

/** Montant minimum d'un retrait, en FCFA. */
export const MIN_WITHDRAWAL = 500;

export const methodName = (id: WithdrawMethod) => WITHDRAW_METHODS.find(m => m.id === id)?.name ?? id;
