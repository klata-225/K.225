import React from 'react';
import { WITHDRAW_METHODS } from '../inventor/withdrawals';

/** Opérateurs proposés par Jèko pour payer (valeur envoyée au serveur dans « moyen ») */
export type PaymentMethod = 'wave' | 'orange' | 'mtn' | 'moov' | 'djamo';

const logo = (id: string) => WITHDRAW_METHODS.find(m => m.id === id)?.logo;

export const PAYMENT_METHODS: { id: PaymentMethod; name: string; logo?: string; initial?: string; color?: string }[] = [
  { id: 'wave', name: 'Wave', logo: logo('wave') },
  { id: 'orange', name: 'Orange Money', logo: logo('orange') },
  { id: 'mtn', name: 'MTN MoMo', logo: logo('mtn') },
  { id: 'moov', name: 'Moov Money', initial: 'M', color: 'bg-[#005BAA]' },
  { id: 'djamo', name: 'Djamo', initial: 'D', color: 'bg-slate-900' },
];

export const paymentMethodName = (id: PaymentMethod) => PAYMENT_METHODS.find(m => m.id === id)?.name ?? id;

const CLE = 'klata.moyen-paiement';

/** Dernier opérateur utilisé sur cet appareil, proposé par défaut */
export function lastPaymentMethod(): PaymentMethod | null {
  try {
    const valeur = localStorage.getItem(CLE);
    return PAYMENT_METHODS.some(m => m.id === valeur) ? (valeur as PaymentMethod) : null;
  } catch {
    return null;
  }
}

export function rememberPaymentMethod(id: PaymentMethod) {
  try {
    localStorage.setItem(CLE, id);
  } catch {
    // Stockage indisponible (navigation privée) : on redemandera la prochaine fois
  }
}

interface PaymentMethodPickerProps {
  value: PaymentMethod | null;
  onChange: (id: PaymentMethod) => void;
  disabled?: boolean;
  legend?: string;
}

/** Choix de l'opérateur avant de payer : le payeur est ensuite envoyé chez lui pour valider. */
export default function PaymentMethodPicker({ value, onChange, disabled, legend = 'Payer avec' }: PaymentMethodPickerProps) {
  return (
    <fieldset disabled={disabled}>
      <legend className="text-sm font-medium text-slate-800 mb-2">{legend}</legend>
      <div role="radiogroup" aria-label={legend} className="grid grid-cols-3 sm:grid-cols-5 gap-2">
        {PAYMENT_METHODS.map(m => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={value === m.id}
            onClick={() => onChange(m.id)}
            className={`flex flex-col items-center gap-2 p-2.5 min-h-22 rounded-2xl border cursor-pointer transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
              value === m.id ? 'border-emerald-600 bg-emerald-50 ring-1 ring-emerald-600' : 'border-slate-200 hover:bg-slate-50'
            }`}
          >
            {m.logo ? (
              <img src={m.logo} alt="" referrerPolicy="no-referrer" className="w-9 h-9 rounded-xl object-cover" />
            ) : (
              <span
                className={`w-9 h-9 rounded-xl ${m.color} text-white font-semibold flex items-center justify-center`}
                aria-hidden="true"
              >
                {m.initial}
              </span>
            )}
            <span className="text-xs font-medium text-slate-700 text-center leading-tight">{m.name}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}
