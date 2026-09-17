import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Copy, Check, ArrowRight, IdCard, MapPin, UserRound } from 'lucide-react';
import Button from './ui/Button';
import { Field, inputClass } from './declaration/formKit';
import { POPULAR_CITIES } from '../data';

export interface NewDeposit {
  code: string;
  docType: string;
  docNumber: string;
  ownerName: string;
  foundPlace: string;
  foundDate: string;
  condition: string;
  depositorName: string;
  depositorPhone: string;
}

interface DepotFormProps {
  onDepositSuccess?: (deposit: NewDeposit) => void;
  /** Ouvre le registre sur la pièce qui vient d'être enregistrée */
  onGoToRegister?: () => void;
  /** Poste de l'agent connecté */
  station?: string;
}

const DOC_TYPES = ['CNI', 'Passeport', 'Permis de conduire', 'Carte bancaire', 'Carte CMU', 'Autre document'];
const CONDITIONS = ['Bon état', 'Légèrement abîmée', 'Très abîmée'];

type FormValues = {
  docType: string;
  docName: string;
  ownerName: string;
  foundPlace: string;
  foundDate: string;
  condition: string;
  depositorName: string;
  depositorPhone: string;
};

const today = () => new Date().toISOString().split('T')[0];

const EMPTY: FormValues = {
  docType: 'CNI',
  docName: '',
  ownerName: '',
  foundPlace: '',
  foundDate: today(),
  condition: 'Bon état',
  depositorName: '',
  depositorPhone: '',
};

/** Code de dépôt à remettre au citoyen. */
export function CodeDisplay({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // presse-papiers indisponible : le code reste sélectionnable
    }
  };

  return (
    <div className="p-5 bg-slate-50 border border-slate-200 rounded-2xl text-center">
      <p className="text-sm text-slate-600">Code de dépôt</p>
      <p className="mt-2 font-mono text-4xl sm:text-5xl font-semibold tracking-[0.15em] text-slate-900 select-all break-all">{code}</p>
      <Button variant="secondary" onClick={copy} className="mt-4">
        {copied ? (
          <>
            <Check className="w-4 h-4 text-emerald-600" aria-hidden="true" />
            Copié
          </>
        ) : (
          <>
            <Copy className="w-4 h-4" aria-hidden="true" />
            Copier
          </>
        )}
      </Button>
    </div>
  );
}

export default function DepotForm({ onDepositSuccess, onGoToRegister, station = '12ème Arrondissement - Cocody (Deux Plateaux)' }: DepotFormProps) {
  const [values, setValues] = useState<FormValues>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof FormValues, string>>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [successCode, setSuccessCode] = useState<string | null>(null);

  const set = (key: keyof FormValues, value: string) => {
    setValues(prev => ({ ...prev, [key]: value }));
    setErrors(prev => {
      if (!prev[key]) return prev;
      const { [key]: _removed, ...rest } = prev;
      return rest;
    });
  };

  const validate = () => {
    const e: Partial<Record<keyof FormValues, string>> = {};
    if (!values.docName.trim()) e.docName = "Indiquez le numéro ou l'intitulé.";
    if (!values.ownerName.trim()) e.ownerName = 'Indiquez le nom inscrit sur la pièce.';
    if (!values.foundPlace.trim()) e.foundPlace = 'Indiquez où la pièce a été trouvée.';
    if (!values.foundDate) e.foundDate = 'Indiquez la date.';
    else if (values.foundDate > today()) e.foundDate = 'La date ne peut pas être dans le futur.';
    if (!values.depositorName.trim()) e.depositorName = 'Indiquez le nom du déposant.';
    const digits = values.depositorPhone.replace(/\D/g, '');
    if (!digits) e.depositorPhone = 'Indiquez son numéro.';
    else if (digits.length < 8) e.depositorPhone = 'Numéro incomplet.';
    return e;
  };

  const finish = (code: string) => {
    setSuccessCode(code);
    setIsLoading(false);
    onDepositSuccess?.({
      code,
      docType: values.docType,
      docNumber: values.docName,
      ownerName: values.ownerName,
      foundPlace: values.foundPlace,
      foundDate: values.foundDate,
      condition: values.condition,
      depositorName: values.depositorName,
      depositorPhone: values.depositorPhone,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = validate();
    if (Object.keys(found).length > 0) {
      setErrors(found);
      document.getElementById(`depot-${Object.keys(found)[0]}`)?.focus();
      return;
    }

    setIsLoading(true);
    const payload = {
      document_id: values.docType,
      commissariat_id: station,
      description:
        `Nom: ${values.ownerName}. Titre: ${values.docName}. Lieu: ${values.foundPlace}. ` +
        `Trouvée le: ${values.foundDate}. État: ${values.condition}. ` +
        `Déposant: ${values.depositorName} (${values.depositorPhone}).`,
    };

    try {
      const response = await fetch('/api/commissariat/depots/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error('API injoignable');
      const data = await response.json();
      finish(data.code_depot || `${Math.floor(100000 + Math.random() * 900000)}`);
    } catch {
      // Simulation locale quand l'API Django n'est pas disponible
      setTimeout(() => finish(`${Math.floor(100000 + Math.random() * 900000)}`), 1000);
    }
  };

  const reset = () => {
    setValues({ ...EMPTY, foundDate: today() });
    setErrors({});
    setSuccessCode(null);
  };

  const sectionTitle = (icon: React.ElementType, title: string) => {
    const Icon = icon;
    return (
      <div className="flex items-center gap-2.5">
        <span className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
          <Icon className="w-4 h-4" aria-hidden="true" />
        </span>
        <h3 className="font-semibold text-slate-900">{title}</h3>
      </div>
    );
  };

  return (
    <div className="max-w-2xl bg-white border border-slate-200 rounded-3xl p-5 sm:p-8 text-left">
      <AnimatePresence mode="wait">
        {successCode ? (
          <motion.div key="success" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-center">
            <span className="mx-auto w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <Check className="w-6 h-6" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-xl font-semibold text-slate-900">Dépôt enregistré</h2>
            <p className="mt-1 text-slate-600">Remettez ce code au déposant.</p>

            <div className="mt-6">
              <CodeDisplay code={successCode} />
            </div>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Button size="lg" onClick={() => onGoToRegister?.()}>
                Voir dans le registre
              </Button>
              <Button variant="secondary" size="lg" onClick={reset}>
                Nouveau dépôt
              </Button>
            </div>
          </motion.div>
        ) : (
          <motion.form key="form" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onSubmit={handleSubmit} noValidate className="space-y-8">
            {/* La pièce */}
            <section className="space-y-4">
              {sectionTitle(IdCard, 'La pièce déposée')}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field id="depot-docType" label="Type de pièce" required>
                  <select id="depot-docType" value={values.docType} onChange={e => set('docType', e.target.value)} className={inputClass()}>
                    {DOC_TYPES.map(t => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field id="depot-docName" label="Numéro de la pièce" required error={errors.docName}>
                  <input
                    id="depot-docName"
                    value={values.docName}
                    onChange={e => set('docName', e.target.value)}
                    placeholder="CI0092482"
                    aria-invalid={!!errors.docName}
                    className={`${inputClass(!!errors.docName)} font-mono`}
                  />
                </Field>

                <Field id="depot-ownerName" label="Nom inscrit sur la pièce" required error={errors.ownerName} className="sm:col-span-2">
                  <input
                    id="depot-ownerName"
                    value={values.ownerName}
                    onChange={e => set('ownerName', e.target.value)}
                    placeholder="Kouamé Konan Yao"
                    autoComplete="off"
                    aria-invalid={!!errors.ownerName}
                    className={inputClass(!!errors.ownerName)}
                  />
                </Field>

                <Field id="depot-condition" label="État de la pièce" required className="sm:col-span-2">
                  <div className="grid grid-cols-3 gap-2">
                    {CONDITIONS.map(c => (
                      <button
                        key={c}
                        type="button"
                        role="radio"
                        aria-checked={values.condition === c}
                        onClick={() => set('condition', c)}
                        className={`min-h-12 px-2 rounded-xl border text-sm font-medium cursor-pointer transition-colors ${
                          values.condition === c ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </Field>
              </div>
            </section>

            {/* Découverte */}
            <section className="space-y-4">
              {sectionTitle(MapPin, 'Où et quand elle a été trouvée')}

              <div className="grid grid-cols-1 sm:grid-cols-5 gap-4">
                <Field id="depot-foundPlace" label="Lieu" required error={errors.foundPlace} className="sm:col-span-3">
                  <input
                    id="depot-foundPlace"
                    list="depot-cities"
                    value={values.foundPlace}
                    onChange={e => set('foundPlace', e.target.value)}
                    placeholder="Plateau, près de la gare Sotra"
                    aria-invalid={!!errors.foundPlace}
                    className={inputClass(!!errors.foundPlace)}
                  />
                  <datalist id="depot-cities">
                    {[...new Set(POPULAR_CITIES)].map(city => (
                      <option key={city} value={city} />
                    ))}
                  </datalist>
                </Field>

                <Field id="depot-foundDate" label="Date" required error={errors.foundDate} className="sm:col-span-2">
                  <input
                    id="depot-foundDate"
                    type="date"
                    max={today()}
                    value={values.foundDate}
                    onChange={e => set('foundDate', e.target.value)}
                    aria-invalid={!!errors.foundDate}
                    className={inputClass(!!errors.foundDate)}
                  />
                </Field>
              </div>
            </section>

            {/* Déposant */}
            <section className="space-y-4">
              {sectionTitle(UserRound, 'Le citoyen qui dépose')}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field id="depot-depositorName" label="Nom complet" required error={errors.depositorName}>
                  <input
                    id="depot-depositorName"
                    value={values.depositorName}
                    onChange={e => set('depositorName', e.target.value)}
                    placeholder="Amadou Diallo"
                    autoComplete="off"
                    aria-invalid={!!errors.depositorName}
                    className={inputClass(!!errors.depositorName)}
                  />
                </Field>

                <Field id="depot-depositorPhone" label="Téléphone" required error={errors.depositorPhone} hint="Pour le versement de sa récompense.">
                  <input
                    id="depot-depositorPhone"
                    type="tel"
                    inputMode="tel"
                    value={values.depositorPhone}
                    onChange={e => set('depositorPhone', e.target.value)}
                    placeholder="07 45 21 11 89"
                    aria-invalid={!!errors.depositorPhone}
                    className={`${inputClass(!!errors.depositorPhone)} font-mono`}
                  />
                </Field>
              </div>
            </section>

            <Button type="submit" size="lg" className="w-full" disabled={isLoading}>
              {isLoading ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" aria-hidden="true" />
                  Enregistrement…
                </>
              ) : (
                <>
                  Enregistrer le dépôt
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              )}
            </Button>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
}
