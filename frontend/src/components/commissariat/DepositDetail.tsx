import React, { useEffect } from 'react';
import { motion } from 'motion/react';
import { X, PackageCheck, Phone } from 'lucide-react';
import Button from '../ui/Button';
import PhotoSignee, { useRechargementPartage } from '../ui/PhotoSignee';
import { DepositRecord, formatDateTime, DEPOSIT_STATUS_LABELS } from './register';

interface DepositDetailProps {
  deposit: DepositRecord;
  onClose: () => void;
  onHandOver: (deposit: DepositRecord) => void;
  /** Recharge le registre quand le lien de la photo a expiré */
  onRenouvelerPhoto?: () => Promise<unknown>;
}

const MISSING = 'Non renseigné';

/** Une valeur absente s'affiche « Non renseigné » plutôt qu'une ligne vide. */
const Row = ({ label, value }: { label: string; value: React.ReactNode }) => {
  const missing = value === null || value === undefined || (typeof value === 'string' && !value.trim());
  return (
    <div className="flex justify-between gap-4 py-2.5 border-b border-slate-100 last:border-0">
      <dt className="text-sm text-slate-500 shrink-0">{label}</dt>
      <dd className={`text-sm text-right min-w-0 break-words ${missing ? 'text-slate-500 italic' : 'text-slate-900'}`}>
        {missing ? MISSING : value}
      </dd>
    </div>
  );
};

/** Date AAAA-MM-JJ au format français, sans décalage de fuseau */
const dayFr = (iso: string) => {
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d.slice(0, 2)}/${m}/${y}` : '';
};

export default function DepositDetail({ deposit, onClose, onHandOver, onRenouvelerPhoto }: DepositDetailProps) {
  const renouveler = useRechargementPartage(onRenouvelerPhoto ?? (() => Promise.resolve()));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-end sm:items-center sm:justify-end" onClick={onClose}>
      <motion.aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="deposit-detail-title"
        initial={{ opacity: 0, x: 40 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 40 }}
        transition={{ type: 'spring', stiffness: 320, damping: 34 }}
        onClick={e => e.stopPropagation()}
        className="w-full sm:max-w-md sm:h-full bg-white sm:rounded-none rounded-t-3xl p-6 overflow-y-auto pb-[max(1.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm text-slate-500">Code de dépôt</p>
            <p id="deposit-detail-title" className="font-mono text-3xl font-semibold text-slate-900 select-all">
              {deposit.code}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-2 -mr-2 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer" aria-label="Fermer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <span
          className={`mt-3 inline-flex items-center gap-1.5 text-sm font-semibold px-3 py-1 rounded-full ${
            deposit.status === 'en_garde' ? 'bg-indigo-50 text-indigo-700' : 'bg-emerald-50 text-emerald-800'
          }`}
        >
          {deposit.status === 'en_garde'
            ? 'En garde au poste'
            : deposit.status === 'restituee'
              ? `Restituée le ${deposit.retrievedAt ? formatDateTime(deposit.retrievedAt) : ''}`
              : DEPOSIT_STATUS_LABELS[deposit.status]}
        </span>

        {deposit.photoUrl && (
          <div className="mt-4">
            <PhotoSignee
              src={deposit.photoUrl}
              alt="Photo de la pièce prise au dépôt"
              className="w-full max-h-64 object-contain rounded-2xl border border-slate-200 bg-slate-50"
              fallbackClassName="w-full h-48 rounded-2xl border border-slate-200"
              onRenouveler={onRenouvelerPhoto ? renouveler : undefined}
            />
          </div>
        )}

        <section className="mt-6">
          <h3 className="text-sm font-semibold text-slate-900">La pièce</h3>
          <dl className="mt-2">
            <Row label="Type" value={deposit.docType} />
            <Row label="Numéro" value={deposit.docNumber ? <span className="font-mono">{deposit.docNumber}</span> : ''} />
            <Row label="Nom inscrit" value={deposit.nameOnDocument} />
            <Row label="État" value={deposit.condition} />
          </dl>
        </section>

        <section className="mt-6">
          <h3 className="text-sm font-semibold text-slate-900">Découverte</h3>
          <dl className="mt-2">
            <Row label="Lieu" value={deposit.foundPlace} />
            <Row label="Date" value={deposit.foundDate ? dayFr(deposit.foundDate) : ''} />
          </dl>
        </section>

        <section className="mt-6">
          <h3 className="text-sm font-semibold text-slate-900">Déposant</h3>
          <dl className="mt-2">
            <Row label="Nom" value={deposit.depositorName} />
            <Row
              label="Téléphone"
              value={
                <a href={`tel:${deposit.depositorPhone.replace(/\s/g, '')}`} className="inline-flex items-center gap-1.5 font-mono text-indigo-600 hover:underline">
                  <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                  {deposit.depositorPhone}
                </a>
              }
            />
          </dl>
        </section>

        <section className="mt-6">
          <h3 className="text-sm font-semibold text-slate-900">Enregistrement</h3>
          <dl className="mt-2">
            <Row label="Déposée le" value={formatDateTime(deposit.depositedAt)} />
            <Row label="Agent" value={deposit.agent} />
          </dl>
        </section>

        {deposit.status === 'en_garde' && (
          <Button variant="success" size="lg" className="mt-8 w-full" onClick={() => onHandOver(deposit)}>
            <PackageCheck className="w-5 h-5" aria-hidden="true" />
            Remettre au propriétaire
          </Button>
        )}
      </motion.aside>
    </div>
  );
}
