import React from 'react';
import { AlertTriangle } from 'lucide-react';
import PaymentModal from '../payment/PaymentModal';
import { PaymentMethod } from '../payment/PaymentMethodPicker';

interface FeePaymentModalProps {
  isPaying: boolean;
  onConfirm: (method: PaymentMethod) => void;
  onCancel: () => void;
  /** Nombre d'annonces activées ensemble (un seul paiement de 100 FCFA) */
  count?: number;
  error?: string;
}

/** Frais d'annonce : le payeur choisit son opérateur, puis valide le paiement chez lui. */
export default function FeePaymentModal({ isPaying, onConfirm, onCancel, count = 1, error }: FeePaymentModalProps) {
  return (
    <PaymentModal
      label={count > 1 ? `Activation de ${count} annonces` : "Activation de l'annonce"}
      amount={100}
      isPaying={isPaying}
      onConfirm={onConfirm}
      onCancel={onCancel}
      confirmId="confirm-fee-payment-btn"
      error={error}
    >
      <p className="mt-2 text-sm text-slate-600">
        Les frais de déclaration de 100 FCFA couvrent l'analyse et l'enregistrement de votre dossier.
      </p>
      <p
        className="mt-4 flex items-start gap-2.5 p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-900"
        id="fee-validity-warning"
      >
        <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
        <span>
          Assurez-vous que la pièce est en cours de validité. Aucun remboursement ne sera effectué en cas de
          déclaration d'une pièce expirée ou non conforme.
        </span>
      </p>
    </PaymentModal>
  );
}
