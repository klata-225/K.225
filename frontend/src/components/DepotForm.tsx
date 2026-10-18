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
import { Field, inputClass, PhotoSlot } from './declaration/formKit';
import { commissariat } from '../api/klata';
import { ApiDepot, ApiDossierGuichet } from '../api/types';
import { dateFr, ETAT_VERS_API, heureFr } from '../api/conversion';
import CodeScanner, { scannerDisponible } from './ui/CodeScanner';
import { imprimerRecuDepot } from '../lib/recu';

interface DepotFormProps {
  /** Le dépôt vient d'être inscrit au registre du poste */
  onDepositSuccess?: (depot: ApiDepot) => void;
  /** Ouvre le registre sur la pièce qui vient d'être enregistrée */
  onGoToRegister?: () => void;
}

const CONDITIONS = ['Bon état', 'Légèrement abîmée', 'Très abîmée'];

/** Le code tel que l'inventeur le présente : « DEP-540127 », avec ou sans tiret. */
const normalize = (value: string) => {
  const clean = value.toUpperCase().replace(/[\s-]/g, '');
  return /^DEP\d+$/.test(clean) ? `DEP-${clean.slice(3)}` : /^\d+$/.test(clean) ? `DEP-${clean}` : clean;
};

const errorText = (error: unknown) => (error instanceof Error ? error.message : 'Une erreur est survenue.');

/** Type court de la pièce, pour le registre. */
const shortDocType = (docName: string) => {
  const name = docName.toLowerCase();
  // Avant « identité » et « carte » : l'attestation et la carte grise ont leurs propres libellés
  if (name.includes('attestation')) return "Attestation d'identité";
  if (name.includes('grise')) return 'Carte grise';
  if (name.includes('cni') || name.includes('identité')) return 'CNI';
  if (name.includes('passeport')) return 'Passeport';
  if (name.includes('permis')) return 'Permis de conduire';
  if (name.includes('bancaire')) return 'Carte bancaire';
  if (name.includes('cmu')) return 'Carte CMU';
  return docName;
};

/** Code de dépôt à remettre au citoyen. */
export function CodeDisplay({ code, label = 'Code de retrait du propriétaire' }: { code: string; label?: string }) {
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
      <p className="text-sm text-slate-600">{label}</p>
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

export default function DepotForm({ onDepositSuccess, onGoToRegister }: DepotFormProps) {
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState('');
  const [isSearching, setIsSearching] = useState(false);

  const [dossier, setDossier] = useState<ApiDossierGuichet | null>(null);
  const [condition, setCondition] = useState(CONDITIONS[0]);
  const [depositorId, setDepositorId] = useState('');
  /** Photo de la pièce prise par l'agent : preuve de son état */
  const [photo, setPhoto] = useState<string | null>(null);
  const [idChecked, setIdChecked] = useState(false);
  const [docChecked, setDocChecked] = useState(false);
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const [saved, setSaved] = useState<ApiDepot | null>(null);
  const [scanning, setScanning] = useState(false);

  const openDossier = async (rawCode: string) => {
    const wanted = normalize(rawCode);
    if (!wanted) {
      setCodeError('Entrez le code du dossier.');
      return;
    }

    setIsSearching(true);
    setCodeError('');
    try {
      const found = await commissariat.dossier(wanted);
      if (found.statut === 'libere') {
        setCodeError('Ce dossier est clôturé : la pièce a déjà été rendue à son propriétaire.');
      } else if (found.depot) {
        setCodeError('Cette pièce a déjà été déposée dans un poste.');
      } else if (found.statut !== 'en_sequestre') {
        setCodeError("La récompense n'est pas consignée. Le dépôt ne peut pas être enregistré.");
      } else {
        setDossier(found);
        setCondition(CONDITIONS[0]);
        setDepositorId('');
        setPhoto(null);
        setIdChecked(false);
        setDocChecked(false);
        setFormError('');
      }
    } catch (error) {
      setCodeError(errorText(error));
    } finally {
      setIsSearching(false);
    }
  };

  const register = async () => {
    if (!dossier?.code_depot) return;
    if (!depositorId.trim()) {
      setFormError("Relevez le numéro de la pièce d'identité de la personne qui dépose.");
      document.getElementById('depot-depositor-id')?.focus();
      return;
    }
    if (!photo) {
      setFormError("Photographiez la pièce : la photo prouve son état au moment du dépôt.");
      return;
    }
    if (!idChecked || !docChecked) {
      setFormError('Confirmez les deux vérifications avant d’enregistrer.');
      return;
    }

    setIsSaving(true);
    setFormError('');
    try {
      const depot = await commissariat.deposer(dossier.code_depot, ETAT_VERS_API[condition] ?? 'bon', depositorId.trim(), photo);
      onDepositSuccess?.(depot);
      setSaved(depot);
    } catch (error) {
      setFormError(errorText(error));
    } finally {
      setIsSaving(false);
    }
  };

  const reset = () => {
    setCode('');
    setCodeError('');
    setDossier(null);
    setSaved(null);
    setFormError('');
  };

  const docType = dossier?.document.type_document ?? '';
  const ownerName = dossier?.document.nom_sur_document ?? '';
  const appointment =
    dossier?.rendez_vous.date
      ? `${dateFr(dossier.rendez_vous.date)} à ${heureFr(dossier.rendez_vous.date)}${
          dossier.rendez_vous.commissariat ? ` · ${dossier.rendez_vous.commissariat}` : ''
        }`
      : 'Aucun rendez-vous annoncé';
  const deadline = dossier?.date_limite_depot
    ? `${dateFr(dossier.date_limite_depot)} à ${heureFr(dossier.date_limite_depot)}`
    : 'Non communiqué';

  // Dépôt enregistré
  if (saved) {
    return (
      <div className="max-w-2xl mx-auto space-y-6" id="depot-success">
        <div className="p-6 sm:p-8 bg-white border border-slate-200 rounded-3xl text-center space-y-5">
          <span className="w-16 h-16 mx-auto rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <Check className="w-8 h-8" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-2xl font-semibold text-slate-900 tracking-tight">Dépôt enregistré</h2>
            <p className="mt-2 text-slate-600">
              {saved.type_document} de {saved.nom_proprietaire}, remise par {saved.deposant_nom || 'la personne qui l’a trouvée'}.
            </p>
          </div>

          {saved.statut === 'litige' && (
            <p className="p-4 bg-rose-50 border border-rose-200 text-rose-900 rounded-2xl text-left" role="alert">
              Cette pièce est signalée volée. Gardez-la au poste : le dossier est bloqué en litige et KLATA est prévenu.
            </p>
          )}

          <CodeDisplay code={saved.code_depot} label="Référence au registre" />

          <Button variant="secondary" className="w-full" onClick={() => imprimerRecuDepot(saved)}>
            Imprimer le reçu de dépôt
          </Button>

          <p className="text-sm text-slate-600">
            Le propriétaire est prévenu. Il se présentera avec son code de retrait, visible seulement dans son espace KLATA.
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

              {scannerDisponible() && (
                <Button variant="secondary" size="lg" className="w-full mt-2" onClick={() => setScanning(true)}>
                  Scanner le QR code
                </Button>
              )}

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
                <h2 className="text-lg font-semibold text-slate-900">{docType}</h2>
                <span className="font-mono text-sm font-semibold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-lg shrink-0">
                  {dossier.code_depot}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Row icon={FileText} label="Numéro de la pièce" value={dossier.document.numero_document || 'Non communiqué'} />
                <Row icon={MapPin} label="Trouvée à" value={dossier.document.lieu_decouverte || 'Non communiqué'} />
                <Row icon={CalendarClock} label="Dépôt annoncé" value={appointment} />
                <Row icon={Hourglass} label="À déposer avant" value={deadline} />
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
                <Row icon={UserRound} label="Nom" value={dossier.deposant.nom || 'Non communiqué'} />
                <Row icon={Phone} label="Téléphone" value={dossier.deposant.telephone || 'Non communiqué'} />
              </div>

              <Field id="depot-depositor-id" label="Numéro de sa pièce d'identité" required>
                <input
                  id="depot-depositor-id"
                  value={depositorId}
                  onChange={e => {
                    setDepositorId(e.target.value);
                    setFormError('');
                  }}
                  autoComplete="off"
                  placeholder="C0123456789"
                  className={`${inputClass(false)} font-mono`}
                />
              </Field>

              <Story label="Dans quelles conditions il a trouvé la pièce" text={dossier.document.description} />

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
                <Row icon={UserRound} label="Nom sur la pièce" value={ownerName} />
              </div>

              <p className="text-sm text-slate-600">
                Son identité complète vous sera montrée à la restitution, quand il présentera son code de retrait.
              </p>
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

              <div className="max-w-xs">
                <PhotoSlot
                  id="depot-photo"
                  label="Photo de la pièce déposée"
                  preview={photo}
                  onChange={url => {
                    setPhoto(url);
                    setFormError('');
                  }}
                />
              </div>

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
      {scanning && (
        <CodeScanner
          onClose={() => setScanning(false)}
          onScan={value => {
            setScanning(false);
            setCode(value.toUpperCase());
            void openDossier(value);
          }}
        />
      )}
    </div>
  );
}
