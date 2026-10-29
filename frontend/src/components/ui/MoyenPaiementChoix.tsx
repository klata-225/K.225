import React from 'react';
import { MOYENS_PAIEMENT, type MoyenPaiement } from '../../lib/moyenPaiement';

interface MoyenPaiementChoixProps {
  value: MoyenPaiement;
  onChange: (moyen: MoyenPaiement) => void;
  disabled?: boolean;
}

/** Choix du Mobile Money avant d'être envoyé sur la page de paiement Jèko. */
export default function MoyenPaiementChoix({ value, onChange, disabled }: MoyenPaiementChoixProps) {
  return (
    <fieldset disabled={disabled}>
      <legend className="text-sm font-medium text-slate-800 mb-2">Payer avec</legend>
      <div className="grid grid-cols-2 gap-2" role="radiogroup">
        {MOYENS_PAIEMENT.map(moyen => (
          <button
            key={moyen.id}
            type="button"
            role="radio"
            aria-checked={value === moyen.id}
            onClick={() => onChange(moyen.id)}
            className={`min-h-12 rounded-xl border text-sm font-semibold cursor-pointer transition-colors ${
              value === moyen.id ? 'border-emerald-600 bg-emerald-50 text-emerald-800' : 'border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {moyen.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
