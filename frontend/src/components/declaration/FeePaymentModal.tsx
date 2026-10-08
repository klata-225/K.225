import React, { useEffect } from 'react';
import { motion } from 'motion/react';
import { X, Lock, AlertTriangle } from 'lucide-react';
import Button from '../ui/Button';

interface FeePaymentModalProps {
  isPaying: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  /** Nombre d'annonces activées ensemble (un seul paiement de 100 FCFA) */
  count?: number;
}

/** Frais d'annonce : le moyen de paiement se choisit sur la page sécurisée de Genius Pay. */
export default function FeePaymentModal({ isPaying, onConfirm, onCancel, count = 1 }: FeePaymentModalProps) {
  const amount = 100;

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
            <p className="text-sm text-slate-500">
              {count > 1 ? `Activation de ${count} annonces` : "Activation de l'annonce"}
            </p>
            <h3 id="fee-modal-title" className="font-display text-3xl font-semibold text-slate-900">
              {amount.toLocaleString('fr-FR')} FCFA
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
        <p className="mt-2 text-sm text-slate-600">
          Les frais de déclaration de 100 FCFA couvrent l'analyse et l'enregistrement de votre dossier.
        </p>
        <p className="mt-4 flex items-start gap-2.5 p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-900" id="fee-validity-warning">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
          <span>
            Assurez-vous que le document est en cours de validité. Aucun remboursement ne sera effectué en cas de
            déclaration de document expiré ou non conforme.
          </span>
        </p>
        <p className="mt-3 p-3.5 bg-slate-50 rounded-xl text-sm text-slate-700">
          Vous choisirez Wave, Orange Money, MTN MoMo ou la carte bancaire sur la page sécurisée de Genius Pay.
        </p>

        <Button size="lg" className="mt-5 w-full" disabled={isPaying} onClick={onConfirm} id="confirm-fee-payment-btn">
          {isPaying ? (
            <>
              <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" aria-hidden="true" />
              Paiement en cours…
            </>
          ) : (
            <>
              <Lock className="w-4 h-4" aria-hidden="true" />
              Payer avec Genius Pay
            </>
          )}
        </Button>
      </motion.div>
    </div>
  );
}
