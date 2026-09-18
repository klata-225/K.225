import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { CreditCard, X, Lock } from 'lucide-react';
import Button from '../ui/Button';
import { Field, inputClass } from './formKit';

export type PaymentMethod = 'wave' | 'orange' | 'mtn' | 'card';

const METHODS: { id: PaymentMethod; name: string; detail: string; logo?: string }[] = [
  {
    id: 'wave',
    name: 'Wave',
    detail: 'Sans frais',
    logo: 'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/bf/f9/f8/bff9f874-954a-58f8-bca4-d62f84b609c1/AppIcon-0-0-1x_U007emarketing-0-5-0-85-220.png/230x0w.webp',
  },
  {
    id: 'orange',
    name: 'Orange Money',
    detail: 'Orange CI',
    logo: 'https://is1-ssl.mzstatic.com/image/thumb/Purple122/v4/64/00/ec/6400ec52-c67d-9bc7-e325-18ffdf294bf8/AppIcon-0-0-1x_U007emarketing-0-0-0-7-0-0-sRGB-0-0-0-GLES2_U002c0-512MB-85-220-0-0.png/230x0w.webp',
  },
  {
    id: 'mtn',
    name: 'MTN MoMo',
    detail: 'MTN CI',
    logo: 'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/4a/da/81/4ada818d-69b7-ea26-8090-e5bf3a71b315/AppIcon_User-0-1x_U007emarketing-0-10-0-85-220.png/230x0w.webp',
  },
  { id: 'card', name: 'Carte', detail: 'Visa / Mastercard' },
];

interface FeePaymentModalProps {
  isPaying: boolean;
  onConfirm: (method: PaymentMethod, account: string) => void;
  onCancel: () => void;
  /** Numéro pré-rempli du compte de l'utilisateur */
  defaultPhone?: string;
}

export default function FeePaymentModal({ isPaying, onConfirm, onCancel, defaultPhone = '' }: FeePaymentModalProps) {
  const [method, setMethod] = useState<PaymentMethod>('wave');
  const [account, setAccount] = useState(defaultPhone);
  const [error, setError] = useState('');

  const isCard = method === 'card';

  const submit = () => {
    const digits = account.replace(/\D/g, '');
    if (isCard ? digits.length < 12 : digits.length < 8) {
      setError(isCard ? 'Numéro de carte incomplet.' : 'Numéro incomplet.');
      document.getElementById('fee-account')?.focus();
      return;
    }
    setError('');
    onConfirm(method, account.trim());
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !isPaying && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isPaying, onCancel]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4" onClick={() => !isPaying && onCancel()}>
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="fee-modal-title"
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 24 }}
        onClick={e => e.stopPropagation()}
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm text-slate-500">Activation de l'annonce</p>
            <h3 id="fee-modal-title" className="font-display text-3xl font-semibold text-slate-900">
              100 FCFA
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isPaying}
            className="p-2 -mr-2 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="mt-2 text-sm text-slate-600">Payé une seule fois. Ce petit montant filtre les fausses annonces.</p>

        <fieldset className="mt-6">
          <legend className="text-sm font-medium text-slate-800 mb-3">Moyen de paiement</legend>
          <div className="grid grid-cols-2 gap-2">
            {METHODS.map(m => {
              const isActive = method === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={isActive}
                  onClick={() => setMethod(m.id)}
                  className={`flex items-center gap-3 p-3 min-h-14 rounded-xl border text-left cursor-pointer transition-all ${
                    isActive ? 'border-indigo-600 bg-indigo-50 ring-1 ring-indigo-600' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {m.logo ? (
                    <img src={m.logo} alt="" referrerPolicy="no-referrer" className="w-8 h-8 rounded-lg object-cover shrink-0" />
                  ) : (
                    <span className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                      <CreditCard className="w-4 h-4" aria-hidden="true" />
                    </span>
                  )}
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-slate-900 truncate">{m.name}</span>
                    <span className="block text-xs text-slate-500 truncate">{m.detail}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <Field
          id="fee-account"
          label={isCard ? 'Numéro de carte' : 'Numéro à débiter'}
          required
          error={error}
          className="mt-5"
        >
          <input
            id="fee-account"
            type="tel"
            inputMode="numeric"
            value={account}
            onChange={e => {
              setAccount(e.target.value);
              setError('');
            }}
            placeholder={isCard ? '4242 4242 4242 4242' : '07 45 21 11 89'}
            className={`${inputClass(!!error)} font-mono`}
          />
        </Field>

        <Button size="lg" className="mt-5 w-full" disabled={isPaying} onClick={submit} id="confirm-fee-payment-btn">
          {isPaying ? (
            <>
              <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" aria-hidden="true" />
              Paiement en cours…
            </>
          ) : (
            <>
              <Lock className="w-4 h-4" aria-hidden="true" />
              Payer 100 FCFA
            </>
          )}
        </Button>
      </motion.div>
    </div>
  );
}
