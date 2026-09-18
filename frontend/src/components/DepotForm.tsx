import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Copy,
  Check,
  ArrowRight,
  ArrowLeft,
  Search,
  AlertCircle,
  UserRound,
  UserCheck,
  FileText,
  Phone,
  MapPin,
  Landmark,
  CalendarClock,
  Hourglass,
} from 'lucide-react';
import Button from './ui/Button';
import { Field, inputClass } from './declaration/formKit';
import { Demande } from '../types';
import SignatureQr from './commissariat/SignatureQr';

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
  /** Dossiers KLATA : c'est là que le code du citoyen est retrouvé */
  demandes: Demande[];
  /** Enregistre le dépôt au registre du poste */
  onDepositSuccess?: (deposit: NewDeposit, demandeId: string) => void;
  /** Ouvre le registre sur la pièce qui vient d'être enregistrée */
  onGoToRegister?: () => void;
  /** Poste de l'agent connecté */
  station?: string;
}

const CONDITIONS = ['Bon état', 'Légèrement abîmée', 'Très abîmée'];

/** Le dossier est prêt pour un dépôt : accepté, payé, pas encore déposé. */
const isDepositable = (d: Demande) =>
  d.status === 'accepted' && d.isPaid && !d.isDeposited && !d.isReleased && !d.isCancelled;

/** Code du dossier, tel que l'inventeur le présente au guichet. */
const dossierCode = (d: Demande) => (d.inventeurCode || d.depositCode || '').toUpperCase();

const normalize = (value: string) => value.toUpperCase().replace(/\s|-/g, '');

/** Convertit une date jj/mm/aaaa en aaaa-mm-jj pour le registre. */
const toIsoDate = (value?: string) => {
  if (!value) return new Date().toISOString().split('T')[0];
  const parts = value.split('/');
  if (parts.length === 3) return `${parts[2]}-${parts[1]}-${parts[0]}`;
  return value;
};

/** Type court de la pièce, pour le registre. */
const shortDocType = (docName: string) => {
  const name = docName.toLowerCase();
  if (name.includes('cni') || name.includes('identité')) return 'CNI';
  if (name.includes('passeport')) return 'Passeport';
  if (name.includes('permis')) return 'Permis de conduire';
  if (name.includes('bancaire')) return 'Carte bancaire';
  if (name.includes('cmu')) return 'Carte CMU';
  return docName;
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
      <p className="text-sm text-slate-600">Code de retrait du propriétaire</p>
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

/** Une ligne d'information dans une fiche d'identité. */
function Row({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <Icon className="w-4 h-4 mt-1 text-slate-400 shrink-0" aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-xs text-slate-500">{label}</p>
        <p className="text-base font-medium text-slate-900 break-words">{value}</p>
      </div>
    </div>
  );
}

/** Récit libre, tel que le citoyen l'a écrit. */
function Story({ label, text }: { label: string; text?: string }) {
  return (
    <div className="p-4 bg-slate-50 rounded-2xl">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-slate-800 leading-relaxed">{text || 'Non renseigné.'}</p>
    </div>
  );
}

export default function DepotForm({ demandes, onDepositSuccess, onGoToRegister, station }: DepotFormProps) {
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState('');
  const [isSearching, setIsSearching] = useState(false);

  const [dossier, setDossier] = useState<Demande | null>(null);
  const [condition, setCondition] = useState(CONDITIONS[0]);
  const [idChecked, setIdChecked] = useState(false);
  const [docChecked, setDocChecked] = useState(false);
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const [successCode, setSuccessCode] = useState<string | null>(null);

  const samples = demandes.filter(d => isDepositable(d) && dossierCode(d)).slice(0, 2);

  const openDossier = async (rawCode: string) => {
    const wanted = normalize(rawCode);
    if (!wanted) {
      setCodeError('Entrez le code du dossier.');
      return;
    }

    setIsSearching(true);
    setCodeError('');

    // Le backend renvoie le dossier ; en son absence, on cherche localement.
    let found: Demande | undefined;
    try {
      const response = await fetch(`/api/commissariat/dossiers/${wanted}/`);
      if (!response.ok) throw new Error('API injoignable');
      found = await response.json();
    } catch {
      found = demandes.find(d => normalize(dossierCode(d)) === wanted);
    }

    setIsSearching(false);

    if (!found) {
      setCodeError("Aucun dossier ne porte ce code. Vérifiez auprès de la personne.");
      return;
    }
    if (found.isReleased) {
      setCodeError('Ce dossier est clôturé : la pièce a déjà été rendue à son propriétaire.');
      return;
    }
    if (found.isDeposited) {
      setCodeError('Cette pièce a déjà été déposée dans un poste.');
      return;
    }
    if (!found.isPaid) {
      setCodeError("La récompense n'est pas encore consignée. Le dépôt ne peut pas être enregistré.");
      return;
    }

    setDossier(found);
    setCondition(CONDITIONS[0]);
    setIdChecked(false);
    setDocChecked(false);
    setFormError('');
  };

  const register = async () => {
    if (!dossier) return;
    if (!idChecked || !docChecked) {
      setFormError('Confirmez les deux vérifications avant d’enregistrer.');
      return;
    }

    setIsSaving(true);
    const retrievalCode = dossier.perdantCode || dossier.retrievalCode || `${Math.floor(100000 + Math.random() * 900000)}`;

    const deposit: NewDeposit = {
      code: retrievalCode,
      docType: shortDocType(dossier.docName),
      docNumber: dossier.docNumber || dossierCode(dossier),
      ownerName: dossier.ownerName,
      foundPlace: dossier.lostPlace,
      foundDate: toIsoDate(dossier.lostDate),
      condition,
      depositorName: dossier.inventeurName || 'Inventeur KLATA',
      depositorPhone: dossier.inventeurPhone || '',
    };

    try {
      const response = await fetch('/api/commissariat/depots/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code_dossier: dossierCode(dossier), commissariat_id: station, etat: condition }),
      });
      if (!response.ok) throw new Error('API injoignable');
    } catch {
      // Simulation locale quand l'API Django n'est pas disponible
    }

    onDepositSuccess?.(deposit, dossier.id);
    setIsSaving(false);
    setSuccessCode(retrievalCode);
  };

  const reset = () => {
    setCode('');
    setCodeError('');
    setDossier(null);
    setSuccessCode(null);
    setFormError('');
  };

  // Dépôt enregistré
  if (successCode && dossier) {
    return (
      <div className="max-w-2xl mx-auto space-y-6" id="depot-success">
        <div className="p-6 sm:p-8 bg-white border border-slate-200 rounded-3xl text-center space-y-5">
          <span className="w-16 h-16 mx-auto rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <Check className="w-8 h-8" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-2xl font-semibold text-slate-900 tracking-tight">Dépôt enregistré</h2>
            <p className="mt-2 text-slate-600">
              {shortDocType(dossier.docName)} de {dossier.ownerName}, remise par {dossier.inventeurName || 'la personne qui l’a trouvée'}.
            </p>
          </div>

          <CodeDisplay code={successCode} />

          <p className="text-sm text-slate-600">
            {dossier.ownerName} présente ce code au guichet pour récupérer sa pièce.
          </p>

          <div className="flex flex-col sm:flex-row gap-3">
            <Button size="lg" className="w-full" onClick={onGoToRegister} id="depot-go-register">
              Voir dans le registre
              <ArrowRight className="w-5 h-5" aria-hidden="true" />
            </Button>
            <Button size="lg" variant="secondary" className="w-full" onClick={reset}>
              Enregistrer un autre dépôt
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto" id="depot-form">
      <AnimatePresence mode="wait">
        {/* Étape 1 : le code du dossier */}
        {!dossier ? (
          <motion.div
            key="code"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="p-6 sm:p-8 bg-white border border-slate-200 rounded-3xl space-y-5"
          >
            <div>
              <h2 className="font-display text-2xl font-semibold text-slate-900 tracking-tight">Code du dossier</h2>
              <p className="mt-2 text-slate-600">
                La personne qui rapporte la pièce le présente sur son téléphone.
              </p>
            </div>

            <form
              onSubmit={e => {
                e.preventDefault();
                openDossier(code);
              }}
              noValidate
            >
              <Field id="depot-code" label="Code" error={codeError} required>
                <input
                  id="depot-code"
                  value={code}
                  onChange={e => {
                    setCode(e.target.value.toUpperCase());
                    setCodeError('');
                  }}
                  placeholder="DEP-000000"
                  autoComplete="off"
                  autoFocus
                  className={`${inputClass(!!codeError)} font-mono text-2xl tracking-[0.12em] text-center h-16`}
                />
              </Field>

              <Button type="submit" size="lg" className="w-full mt-2" disabled={isSearching} id="depot-search-btn">
                {isSearching ? (
                  'Recherche…'
                ) : (
                  <>
                    <Search className="w-5 h-5" aria-hidden="true" />
                    Ouvrir le dossier
                  </>
                )}
              </Button>
            </form>

            {samples.length > 0 && (
              <div className="pt-4 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-500">Dossiers en attente de dépôt</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {samples.map(d => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        setCode(dossierCode(d));
                        openDossier(dossierCode(d));
                      }}
                      className="min-h-11 px-3 font-mono text-sm font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-xl cursor-pointer transition-colors"
                    >
                      {dossierCode(d)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        ) : (
          /* Étape 2 : vérifier les identités */
          <motion.div
            key="dossier"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="space-y-4"
            id="depot-dossier"
          >
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-2 min-h-11 -ml-1 pr-3 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Changer de code
            </button>

            {/* La pièce */}
            <section className="p-5 sm:p-6 bg-white border border-slate-200 rounded-3xl space-y-4">
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-lg font-semibold text-slate-900">{shortDocType(dossier.docName)}</h2>
                <span className="font-mono text-sm font-semibold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-lg shrink-0">
                  {dossierCode(dossier)}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Row icon={FileText} label="Numéro de la pièce" value={dossier.docNumber || 'Non communiqué'} />
                <Row icon={MapPin} label="Perdue à" value={dossier.lostPlace} />
                <Row
                  icon={CalendarClock}
                  label="Dépôt annoncé"
                  value={
                    dossier.plannedDepositDate
                      ? `${dossier.plannedDepositDay || ''} ${dossier.plannedDepositDetail || ''} à ${dossier.plannedDepositTime || ''}`.trim()
                      : 'Aucun rendez-vous annoncé'
                  }
                />
                <Row
                  icon={Hourglass}
                  label="Délai de dépôt"
                  value={dossier.depositDeadlineDay || 'Non communiqué'}
                />
              </div>
            </section>

            {/* Celui qui dépose */}
            <section className="p-5 sm:p-6 bg-white border border-slate-200 rounded-3xl space-y-4">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <UserRound className="w-4 h-4" aria-hidden="true" />
                </span>
                <h2 className="text-lg font-semibold text-slate-900">Se présente au guichet</h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Row icon={UserRound} label="Nom" value={dossier.inventeurName || 'Non communiqué'} />
                <Row icon={Phone} label="Téléphone" value={dossier.inventeurPhone || 'Non communiqué'} />
                <Row
                  icon={FileText}
                  label="Pièce d'identité"
                  value={<span className="font-mono">{dossier.inventeurIdNumber || 'À relever'}</span>}
                />
              </div>

              <Story label="Dans quelles conditions il a trouvé la pièce" text={dossier.foundDescription} />

              <label className="flex items-start gap-3 p-4 bg-slate-50 rounded-2xl cursor-pointer">
                <input
                  type="checkbox"
                  checked={idChecked}
                  onChange={e => {
                    setIdChecked(e.target.checked);
                    setFormError('');
                  }}
                  id="depot-check-identity"
                  className="w-5 h-5 mt-0.5 shrink-0 accent-indigo-600"
                />
                <span className="text-slate-800">J'ai vérifié sa pièce d'identité.</span>
              </label>
            </section>

            {/* Celui qui viendra retirer */}
            <section className="p-5 sm:p-6 bg-white border border-slate-200 rounded-3xl space-y-4">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-accent-50 text-accent-700 flex items-center justify-center shrink-0">
                  <UserCheck className="w-4 h-4" aria-hidden="true" />
                </span>
                <h2 className="text-lg font-semibold text-slate-900">Viendra retirer la pièce</h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Row icon={UserRound} label="Nom sur la pièce" value={dossier.ownerName} />
                <Row icon={Phone} label="Téléphone" value={dossier.loserPhone} />
                <Row
                  icon={Landmark}
                  label="Code de retrait"
                  value={<span className="font-mono">{dossier.perdantCode || dossier.retrievalCode || 'Généré au dépôt'}</span>}
                />
              </div>

              <Story label="Dans quelles conditions elle a été perdue" text={dossier.lostDescription} />
            </section>

            {/* État puis enregistrement */}
            <section className="p-5 sm:p-6 bg-white border border-slate-200 rounded-3xl space-y-4">
              <Field id="depot-condition" label="État de la pièce" required>
                <select
                  id="depot-condition"
                  value={condition}
                  onChange={e => setCondition(e.target.value)}
                  className={inputClass(false)}
                >
                  {CONDITIONS.map(c => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </Field>

              <label className="flex items-start gap-3 p-4 bg-slate-50 rounded-2xl cursor-pointer">
                <input
                  type="checkbox"
                  checked={docChecked}
                  onChange={e => {
                    setDocChecked(e.target.checked);
                    setFormError('');
                  }}
                  id="depot-check-document"
                  className="w-5 h-5 mt-0.5 shrink-0 accent-indigo-600"
                />
                <span className="text-slate-800">La pièce remise correspond bien à ce dossier.</span>
              </label>

              {idChecked && docChecked && (
                <div className="p-4 bg-slate-50 rounded-2xl">
                  <SignatureQr
                    token={dossierCode(dossier)}
                    caption="La personne scanne ce code pour signer le dépôt."
                  />
                </div>
              )}

              {formError && (
                <p className="flex items-center gap-2 text-sm text-rose-700" role="alert">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {formError}
                </p>
              )}

              <Button size="lg" className="w-full" onClick={register} disabled={isSaving} id="depot-submit-btn">
                {isSaving ? 'Enregistrement…' : 'Enregistrer le dépôt'}
              </Button>
            </section>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
