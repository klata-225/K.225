import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { X, Lock } from 'lucide-react';
import Button from '../ui/Button';
import PaymentMethodPicker, {
  PaymentMethod,
  lastPaymentMethod,
  paymentMethodName,
  rememberPaymentMethod,
} from './PaymentMethodPicker';

interface PaymentModalProps {
  /** Ce qui est payé, au-dessus du montant */
  label: string;
  /** Montant en FCFA ; absent, le libellé sert de titre */
  amount?: number;
  isPaying: boolean;
  onConfirm: (method: PaymentMethod) => void;
  onCancel: () => void;
  /** Id du bouton de paiement (tests de bout en bout) */
  confirmId: string;
  /** Explications propres au paiement, entre le montant et le choix de l'opérateur */
  children?: React.ReactNode;
  error?: string;
}

/** Fenêtre de paiement : le payeur choisit son opérateur, puis valide le paiement chez lui. */
export default function PaymentModal({
  label,
  amount,
  isPaying,
  onConfirm,
  onCancel,
  confirmId,
  children,
  error,
}: PaymentModalProps) {
  const [method, setMethod] = useState<PaymentMethod | null>(lastPaymentMethod);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !isPaying && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isPaying, onCancel]);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      onClick={() => !isPaying && onCancel()}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="payment-modal-title"
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 24 }}
        onClick={e => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[100dvh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            {amount !== undefined && <p className="text-sm text-slate-500">{label}</p>}
            <h3 id="payment-modal-title" className="font-display text-3xl font-semibold text-slate-900">
              {amount !== undefined ? `${amount.toLocaleString('fr-FR')} FCFA` : label}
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

        {children}

        <div className="mt-4">
          <PaymentMethodPicker value={method} onChange={setMethod} disabled={isPaying} />
        </div>
        <p className="mt-3 text-sm text-slate-600">
          {method
            ? `Vous allez être redirigé vers ${paymentMethodName(method)} pour valider le paiement, puis ramené sur KLATA.`
            : 'Choisissez votre moyen de paiement.'}
        </p>

        {error && (
          <p className="mt-3 p-3 bg-rose-50 text-rose-800 text-sm rounded-xl" role="alert">
            {error}
          </p>
        )}

        <Button
          size="lg"
          className="mt-5 w-full"
          disabled={isPaying || !method}
          onClick={() => {
            if (!method) return;
            rememberPaymentMethod(method);
            onConfirm(method);
          }}
          id={confirmId}
        >
          {isPaying ? (
            <>
              <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" aria-hidden="true" />
              Paiement en cours…
            </>
          ) : (
            <>
              <Lock className="w-4 h-4" aria-hidden="true" />
              {method ? `Payer avec ${paymentMethodName(method)}` : 'Payer'}
            </>
          )}
        </Button>
      </motion.div>
    </div>
  );
}
