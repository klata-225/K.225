import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Check, ScanLine, ChevronDown, ShieldCheck, Search, PartyPopper } from 'lucide-react';
import { DOCUMENT_CONFIGS, POPULAR_CITIES } from '../data';
import { User, DeclarationPerte, DeclarationDecouverte } from '../types';
import Button from './ui/Button';
import { Field, inputClass, DocTypeGrid, PhotoSlot, SHORT_DOC_NAMES, docIcon } from './declaration/formKit';
import FeePaymentModal from './declaration/FeePaymentModal';
import { getSimulatedOcrDetails } from './declaration/ocr';

interface DeclarationFormProps {
  /** Situation traitée par la page : perte ou découverte */
  mode: 'PERDANT' | 'INVENTEUR';
  /** Retour à la page d'accueil */
  onBack: () => void;
  /** Libellé du bouton de retour */
  backLabel?: string;
  currentUser: User | null;
  onTriggerAuth: (mode?: 'login' | 'register') => void;
  /** Pièces déjà signalées trouvées : c'est là que se cherche la correspondance */
  foundDeclarations?: DeclarationDecouverte[];
  onAddLossDeclaration: (declaration: Omit<DeclarationPerte, 'id' | 'userId' | 'createdAt' | 'status'>) => void;
  onAddFoundDeclaration: (declaration: Omit<DeclarationDecouverte, 'id' | 'userId' | 'createdAt' | 'status' | 'isFeePaid'>) => void;
}

type FormType = 'PERDANT' | 'INVENTEUR';
type Errors = Record<string, string>;

interface DocData {
  ownerName: string;
  documentNumber: string;
  birthDate: string;
  birthPlace: string;
  extraField1: string;
  recto: string | null;
  verso: string | null;
}

type Done = { kind: 'loss'; count: number } | { kind: 'found'; ownerName: string; count: number };

const STEPS: Record<FormType, { label: string; title: string; hint: string }[]> = {
  PERDANT: [
    { label: 'Documents', title: 'Quels documents avez-vous perdus ?', hint: 'Vous pouvez en choisir plusieurs.' },
    { label: 'Informations', title: 'Ce qui est inscrit sur vos documents', hint: 'Ces informations servent à reconnaître vos pièces.' },
    { label: 'Circonstances', title: 'Où et quand les avez-vous perdus ?', hint: 'Une estimation suffit.' },
  ],
  INVENTEUR: [
    { label: 'Document', title: 'Quel document avez-vous trouvé ?', hint: 'Plusieurs pièces trouvées ensemble ? Cochez-les toutes.' },
    { label: 'Photos', title: 'Photographiez le document', hint: 'Puis recopiez le nom écrit dessus.' },
    { label: 'Circonstances', title: 'Où et quand l’avez-vous trouvé ?', hint: 'Ces informations aident le propriétaire à le reconnaître.' },
  ],
};

/** Champs propres à chaque type de document (le nom est géré à part). */
const DOC_EXTRA_FIELDS: Record<string, { key: keyof DocData; label: string; placeholder?: string; type?: 'date'; required?: boolean; hint?: string; numeric?: boolean; maxLength?: number }[]> = {
  cni: [
    { key: 'birthDate', label: 'Date de naissance', type: 'date', required: true },
    { key: 'birthPlace', label: 'Lieu de naissance', placeholder: 'ex. Bouaké', required: true },
    { key: 'documentNumber', label: 'Numéro de CNI', placeholder: 'ex. C01234567890' },
  ],
  passport: [
    { key: 'documentNumber', label: 'Numéro de passeport', placeholder: 'ex. 12AA34567' },
    { key: 'extraField1', label: 'Pays émetteur', placeholder: "ex. Côte d'Ivoire" },
  ],
  license: [
    { key: 'documentNumber', label: 'Numéro de permis', placeholder: 'ex. 12/34567/89' },
    { key: 'extraField1', label: 'Catégorie', placeholder: 'ex. B' },
  ],
  'bank-card': [
    { key: 'documentNumber', label: '4 derniers chiffres', placeholder: 'ex. 4321', numeric: true, maxLength: 4, hint: 'Ne saisissez jamais le numéro complet.' },
    { key: 'extraField1', label: 'Banque', placeholder: 'ex. SGCI, Ecobank, SIB' },
  ],
};

const emptyDoc = (): DocData => ({ ownerName: '', documentNumber: '', birthDate: '', birthPlace: '', extraField1: '', recto: null, verso: null });
const emptyDocs = () => Object.fromEntries(DOCUMENT_CONFIGS.map(d => [d.id, emptyDoc()])) as Record<string, DocData>;
const today = () => new Date().toISOString().split('T')[0];

/** Compare deux noms sans se laisser arrêter par les accents ni la casse. */
const normalizeName = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

export default function DeclarationForm({ mode, onBack, backLabel = "Retour à l'accueil", currentUser, onTriggerAuth, onAddLossDeclaration, onAddFoundDeclaration, foundDeclarations = [] }: DeclarationFormProps) {
  const formType: FormType = mode;
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const [done, setDone] = useState<Done | null>(null);
  /** Recherche lancée juste après la déclaration de perte */
  const [searching, setSearching] = useState(false);
  /** Pièces déjà signalées au nom déclaré */
  const [foundMatches, setFoundMatches] = useState<DeclarationDecouverte[]>([]);

  // Perdant
  const [selectedDocs, setSelectedDocs] = useState<string[]>(['cni']);
  const [docs, setDocs] = useState<Record<string, DocData>>(emptyDocs);
  const [sameName, setSameName] = useState(true);
  const [sharedName, setSharedName] = useState('');
  const [activeDoc, setActiveDoc] = useState('cni');
  const [scanOpen, setScanOpen] = useState(false);

  // Inventeur
  const [foundDocTypes, setFoundDocTypes] = useState<string[]>(['cni']);
  const [foundOwnerName, setFoundOwnerName] = useState('');
  const [recto, setRecto] = useState<string | null>(null);
  const [verso, setVerso] = useState<string | null>(null);
  const [showPayment, setShowPayment] = useState(false);
  const [isPaying, setIsPaying] = useState(false);

  // Commun
  const [date, setDate] = useState(today);
  const [place, setPlace] = useState('');
  const [description, setDescription] = useState('');
  /** Numéro du déclarant : il n'a pas de compte, c'est ce numéro qui le retrouvera */
  const [ownerPhone, setOwnerPhone] = useState(currentUser?.phone ?? '');

  const cardRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const isLoss = formType === 'PERDANT';
  const steps = STEPS[formType];
  const isLastStep = step === steps.length - 1;
  const tone = isLoss ? 'accent' : 'success';
  const multipleDocs = selectedDocs.length > 1;
  const useSharedName = multipleDocs && sameName;

  const resetAll = () => {
    setStep(0);
    setErrors({});
    setSelectedDocs(['cni']);
    setDocs(emptyDocs());
    setSameName(true);
    setSharedName('');
    setActiveDoc('cni');
    setScanOpen(false);
    setFoundDocTypes(['cni']);
    setFoundOwnerName('');
    setRecto(null);
    setVerso(null);
    setDate(today());
    setPlace('');
    setDescription('');
  };

  const goToStep = (next: number) => {
    setErrors({});
    setStep(next);
    requestAnimationFrame(() => {
      const top = cardRef.current?.getBoundingClientRect().top ?? 0;
      if (top < 64 || top > 96) cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      headingRef.current?.focus({ preventScroll: true });
    });
  };

  const clearError = (key: string) =>
    setErrors(prev => {
      if (!prev[key]) return prev;
      const { [key]: _removed, ...rest } = prev;
      return rest;
    });

  const updateDoc = (docId: string, patch: Partial<DocData>) => {
    setDocs(prev => ({ ...prev, [docId]: { ...prev[docId], ...patch } }));
    Object.keys(patch).forEach(field => clearError(`${docId}.${field}`));
  };

  const toggleFoundDoc = (docId: string) => {
    setFoundDocTypes(prev => {
      if (prev.includes(docId)) return prev.length === 1 ? prev : prev.filter(id => id !== docId);
      return [...prev, docId];
    });
  };

  const toggleLostDoc = (docId: string) => {
    setSelectedDocs(prev => {
      if (prev.includes(docId)) return prev.length === 1 ? prev : prev.filter(id => id !== docId);
      return [...prev, docId];
    });
  };

  // Préremplissage simulé dès que recto et verso sont chargés
  const setLostDocPhoto = (docId: string, side: 'recto' | 'verso', dataUrl: string) => {
    const current = docs[docId];
    const next: Partial<DocData> = { [side]: dataUrl };
    const hasBoth = (side === 'recto' ? dataUrl : current.recto) && (side === 'verso' ? dataUrl : current.verso);
    if (hasBoth) {
      const ocr = getSimulatedOcrDetails(docId);
      Object.assign(next, {
        ownerName: ocr.name,
        documentNumber: ocr.number,
        birthDate: ocr.birthDate ?? current.birthDate,
        birthPlace: ocr.birthPlace ?? current.birthPlace,
        extraField1: ocr.extraField1 ?? current.extraField1,
      });
      if (useSharedName && !sharedName) setSharedName(ocr.name);
    }
    updateDoc(docId, next);
  };

  const validate = (): Errors => {
    const e: Errors = {};
    if (isLoss && step === 1) {
      if (useSharedName && !sharedName.trim()) e.sharedName = 'Indiquez le nom inscrit sur vos documents.';
      selectedDocs.forEach(id => {
        const d = docs[id];
        if (!useSharedName && !d.ownerName.trim()) e[`${id}.ownerName`] = 'Indiquez le nom inscrit sur le document.';
        if (id === 'cni') {
          if (!d.birthDate) e['cni.birthDate'] = 'Indiquez la date de naissance.';
          if (!d.birthPlace.trim()) e['cni.birthPlace'] = 'Indiquez le lieu de naissance.';
        }
      });
    }
    if (!isLoss && step === 1) {
      if (!recto) e.recto = 'Ajoutez la photo du recto.';
      if (!verso) e.verso = 'Ajoutez la photo du verso.';
      if (!foundOwnerName.trim()) e.foundOwnerName = 'Recopiez le nom écrit sur la pièce.';
    }
    if (step === 2) {
      if (isLoss && ownerPhone.replace(/\D/g, '').length < 8) e.ownerPhone = 'Indiquez le numéro où vous prévenir.';
      if (!date) e.date = 'Indiquez une date.';
      if (!place.trim()) e.place = 'Indiquez un lieu, même approximatif.';
      if (!isLoss && !description.trim()) e.description = "Décrivez brièvement l'endroit et l'état du document.";
    }
    return e;
  };

  const submitLoss = () => {
    selectedDocs.forEach(docId => {
      const d = docs[docId];
      const prefix = d.extraField1
        ? docId === 'license'
          ? `[Catégorie: ${d.extraField1}] `
          : docId === 'bank-card'
            ? `[Banque: ${d.extraField1}] `
            : docId === 'passport'
              ? `[Nationalité: ${d.extraField1}] `
              : ''
        : '';
      onAddLossDeclaration({
        documentTypeId: docId,
        ownerName: useSharedName ? sharedName.trim() : d.ownerName.trim(),
        ownerBirthDate: d.birthDate,
        ownerBirthPlace: d.birthPlace,
        documentNumber: d.documentNumber,
        lostDate: date,
        lostPlace: place.trim(),
        ownerPhone: ownerPhone.trim(),
        description: `${prefix}${description}`.trim(),
      });
    });
    // On cherche parmi les pièces déjà signalées trouvées, au nom déclaré
    const nomCherche = normalizeName(useSharedName ? sharedName : docs[selectedDocs[0]].ownerName);
    const trouvees = foundDeclarations.filter(
      f => selectedDocs.includes(f.documentTypeId) && normalizeName(f.ownerName).includes(nomCherche)
    );

    setDone({ kind: 'loss', count: selectedDocs.length });
    setFoundMatches(trouvees);
    setSearching(true);
    setTimeout(() => setSearching(false), 2200);
    resetAll();
  };

  const confirmFoundPayment = () => {
    setIsPaying(true);
    setTimeout(() => {
      const ownerName = foundOwnerName.trim() || getSimulatedOcrDetails(foundDocTypes[0]).name;
      foundDocTypes.forEach(typeId => {
        const ocr = getSimulatedOcrDetails(typeId, description);
        onAddFoundDeclaration({
          documentTypeId: typeId,
          ownerName,
          documentNumber: ocr.number,
          foundDate: date,
          foundPlace: place.trim(),
          description: description.trim() || undefined,
          photoUrl: recto || undefined,
          photoVersoUrl: verso || undefined,
        });
      });
      setIsPaying(false);
      setShowPayment(false);
      setDone({ kind: 'found', ownerName, count: foundDocTypes.length });
      resetAll();
    }, 1500);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const stepErrors = validate();
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors);
      // Affiche l'onglet du premier document incomplet
      const firstDocError = Object.keys(stepErrors).find(k => k.includes('.'));
      if (firstDocError) setActiveDoc(firstDocError.split('.')[0]);
      return;
    }
    if (!isLastStep) {
      goToStep(step + 1);
      if (isLoss && step === 0 && !selectedDocs.includes(activeDoc)) setActiveDoc(selectedDocs[0]);
      return;
    }
    if (isLoss) submitLoss();
    else setShowPayment(true);
  };

  const docHasError = (docId: string) => Object.keys(errors).some(k => k.startsWith(`${docId}.`));
  const docIsComplete = (docId: string) => {
    const d = docs[docId];
    const nameOk = useSharedName ? !!sharedName.trim() : !!d.ownerName.trim();
    return nameOk && (docId !== 'cni' || (!!d.birthDate && !!d.birthPlace.trim()));
  };

  const summary = (isLoss ? selectedDocs : foundDocTypes).map(id => SHORT_DOC_NAMES[id]).join(', ');

  return (
    <section className="py-5 sm:py-12 bg-slate-50 min-h-[calc(100vh-4rem)]" id="declaration-form-section">
      <div className="max-w-2xl mx-auto px-4 sm:px-6">
        <header className="mb-4 sm:mb-8">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 min-h-11 -ml-1 pr-3 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            {backLabel}
          </button>

          <h1 className="mt-2 font-display text-2xl sm:text-4xl font-semibold text-slate-900 tracking-tight">
            {isLoss ? "J'ai perdu un document" : "J'ai trouvé un document"}
          </h1>
          <p className="mt-1 sm:mt-2 text-sm sm:text-base text-slate-600">
            {isLoss ? 'Gratuit et sans inscription. Moins de 2 minutes.' : 'Moins de 2 minutes. Activation : 100 FCFA.'}
          </p>
        </header>

        <div ref={cardRef} className="scroll-mt-20 bg-white rounded-3xl border border-slate-200 shadow-sm">
          {searching ? (
            <div className="p-8 sm:p-12 text-center" id="declaration-searching" role="status" aria-live="polite">
              <span className="mx-auto w-16 h-16 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <span className="w-8 h-8 border-[3px] border-indigo-200 border-t-indigo-600 rounded-full animate-spin" aria-hidden="true" />
              </span>
              <h2 className="mt-6 font-display text-2xl font-semibold text-slate-900">Recherche en cours…</h2>
              <p className="mt-2 text-slate-600">
                Nous comparons votre déclaration avec les pièces déjà déposées en Côte d'Ivoire.
              </p>
              <ul className="mt-6 max-w-sm mx-auto space-y-2 text-left text-sm text-slate-600">
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                  Déclaration enregistrée
                </li>
                <li className="flex items-center gap-2">
                  <Search className="w-4 h-4 text-indigo-600 shrink-0 animate-pulse" aria-hidden="true" />
                  Recherche des pièces signalées à votre nom
                </li>
              </ul>
            </div>
          ) : done ? (
            <div className="p-6 sm:p-10 text-center animate-scale-in" id="declaration-success" role="status">
              {done.kind === 'loss' && foundMatches.length > 0 ? (
                <>
                  <span className="mx-auto w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                    <PartyPopper className="w-7 h-7" aria-hidden="true" />
                  </span>
                  <h2 className="mt-5 font-display text-2xl sm:text-3xl font-semibold text-slate-900">
                    {foundMatches.length > 1
                      ? `${foundMatches.length} de vos pièces ont été déclarées trouvées`
                      : 'Votre pièce a été déclarée trouvée'}
                  </h2>
                  <p className="mt-2 text-slate-600">
                    {foundMatches.length > 1
                      ? 'Des personnes les ont rapportées et attendent de les rendre.'
                      : "Une personne l'a rapportée et attend de la rendre."}
                  </p>

                  <ul className="mt-6 max-w-sm mx-auto space-y-2 text-left">
                    {foundMatches.map(f => {
                      const Icon = docIcon(f.documentTypeId);
                      return (
                        <li key={f.id} className="flex items-center gap-3 p-3.5 bg-emerald-50 rounded-2xl">
                          <span className="w-10 h-10 rounded-xl bg-white text-emerald-700 flex items-center justify-center shrink-0">
                            <Icon className="w-5 h-5" aria-hidden="true" />
                          </span>
                          <span className="min-w-0">
                            <span className="block font-semibold text-slate-900 truncate">
                              {SHORT_DOC_NAMES[f.documentTypeId] ?? f.documentTypeId}
                            </span>
                            <span className="block text-sm text-slate-600 truncate">Trouvée à {f.foundPlace}</span>
                          </span>
                        </li>
                      );
                    })}
                  </ul>

                  <div className="mt-8 flex flex-col gap-3 max-w-sm mx-auto">
                    {currentUser ? (
                      <Button size="lg" onClick={onBack}>
                        Voir dans mon espace
                        <ArrowRight className="w-5 h-5" aria-hidden="true" />
                      </Button>
                    ) : (
                      <Button size="lg" onClick={() => onTriggerAuth('register')} id="declaration-signup-btn">
                        Créer mon compte pour la récupérer
                        <ArrowRight className="w-5 h-5" aria-hidden="true" />
                      </Button>
                    )}
                    <p className="text-sm text-slate-500">
                      Votre compte se crée avec le numéro que vous venez de laisser. Vous y retrouverez cette
                      déclaration.
                    </p>
                  </div>
                </>
              ) : done.kind === 'loss' ? (
                <>
                  <span className="mx-auto w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                    <Check className="w-7 h-7" aria-hidden="true" />
                  </span>
                  <h2 className="mt-5 font-display text-2xl sm:text-3xl font-semibold text-slate-900">
                    {done.count > 1 ? `Vos ${done.count} déclarations sont enregistrées` : 'Votre déclaration est enregistrée'}
                  </h2>
                  <p className="mt-2 text-slate-600">
                    Votre pièce n'a pas encore été signalée. La recherche continue jour et nuit : dès qu'une pièce à
                    votre nom est déposée, vous êtes prévenu par SMS.
                  </p>

                  <div className="mt-8 flex flex-col gap-3 max-w-sm mx-auto">
                    {currentUser ? (
                      <Button size="lg" onClick={onBack}>
                        Voir dans mon espace
                        <ArrowRight className="w-5 h-5" aria-hidden="true" />
                      </Button>
                    ) : (
                      <Button size="lg" onClick={() => onTriggerAuth('register')} id="declaration-signup-btn">
                        Créer mon compte pour suivre ma déclaration
                        <ArrowRight className="w-5 h-5" aria-hidden="true" />
                      </Button>
                    )}
                    <Button variant="secondary" size="lg" onClick={() => setDone(null)}>
                      Déclarer un autre document
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <span className="mx-auto w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                    <PartyPopper className="w-7 h-7" aria-hidden="true" />
                  </span>
                  <h2 className="mt-5 font-display text-2xl font-semibold text-slate-900">
                    {done.count > 1 ? `${done.count} annonces activées` : 'Annonce activée'}
                  </h2>
                  <p className="mt-2 text-slate-600">
                    Au nom de <strong className="font-semibold text-slate-900">{done.ownerName}</strong>
                  </p>
                  <p className="mt-2 text-sm text-slate-500">Vous serez prévenu dès que le propriétaire réclame le document.</p>
                  <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
                    <Button onClick={onBack}>{backLabel}</Button>
                    <Button variant="secondary" onClick={() => setDone(null)}>
                      Faire une autre déclaration
                    </Button>
                  </div>
                </>
              )}
            </div>
          ) : !isLoss && !currentUser ? (
            <div className="p-6 sm:p-10 text-center">
              <span className="mx-auto w-14 h-14 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <ShieldCheck className="w-7 h-7" aria-hidden="true" />
              </span>
              <h2 className="mt-5 font-display text-2xl font-semibold text-slate-900">Connectez-vous pour continuer</h2>
              <p className="mt-2 text-slate-600 max-w-md mx-auto">
                Votre numéro permet au propriétaire de vous retrouver et de vous verser la récompense. Connexion par code SMS, sans mot de passe.
              </p>
              <Button variant="success" size="lg" className="mt-8 w-full sm:w-auto" onClick={() => onTriggerAuth('login')} id="form-inventeur-login-btn">
                Se connecter avec mon numéro
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate id="declaration-actual-form">
              {/* Progression */}
              <div className="px-5 sm:px-8 pt-4 sm:pt-7">
                <ol className="grid grid-cols-3 gap-2" aria-label="Progression">
                  {steps.map((s, i) => (
                    <li key={s.label} aria-current={i === step ? 'step' : undefined}>
                      <span className={`block h-1.5 rounded-full transition-colors ${i <= step ? (isLoss ? 'bg-accent-600' : 'bg-emerald-600') : 'bg-slate-200'}`} />
                      <span className={`mt-2 hidden sm:block text-xs font-medium ${i === step ? 'text-slate-900' : 'text-slate-500'}`}>{s.label}</span>
                    </li>
                  ))}
                </ol>
                <p className="mt-3 sm:mt-5 text-xs font-medium text-slate-500">
                  Étape {step + 1} sur {steps.length}
                </p>
                <h2 ref={headingRef} tabIndex={-1} className="mt-0.5 text-lg sm:text-2xl font-semibold text-slate-900 outline-none leading-snug">
                  {steps[step].title}
                </h2>
                <p className="mt-1 text-sm text-slate-600">{steps[step].hint}</p>
              </div>

              <div className="px-5 sm:px-8 py-5 sm:py-6">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={`${formType}-${step}`}
                    initial={{ opacity: 0, x: 12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -12 }}
                    transition={{ duration: 0.18 }}
                  >
                    {/* ÉTAPE 1 : type(s) de document */}
                    {step === 0 && (
                      <DocTypeGrid
                        selected={isLoss ? selectedDocs : foundDocTypes}
                        multiple
                        tone={tone}
                        onToggle={isLoss ? toggleLostDoc : toggleFoundDoc}
                      />
                    )}

                    {/* ÉTAPE 2 (perdant) : informations par document */}
                    {step === 1 && isLoss && (
                      <div className="space-y-5">
                        {multipleDocs && (
                          <div className="space-y-3">
                            <label className="flex items-center gap-3 min-h-11 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={sameName}
                                onChange={e => setSameName(e.target.checked)}
                                className="w-5 h-5 rounded accent-indigo-600 cursor-pointer"
                              />
                              <span className="text-sm text-slate-800">Le même nom figure sur tous mes documents</span>
                            </label>
                            {sameName && (
                              <Field id="shared-name" label="Nom complet" required error={errors.sharedName} hint="Tel qu'il est écrit sur les documents.">
                                <input
                                  id="shared-name"
                                  value={sharedName}
                                  onChange={e => {
                                    setSharedName(e.target.value);
                                    clearError('sharedName');
                                  }}
                                  autoComplete="name"
                                  placeholder="ex. Kouamé Konan Yao"
                                  className={inputClass(!!errors.sharedName)}
                                />
                              </Field>
                            )}
                          </div>
                        )}

                        {multipleDocs && (
                          <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-5 px-5 sm:mx-0 sm:px-0" role="tablist" aria-label="Documents">
                            {selectedDocs.map(id => {
                              const Icon = docIcon(id);
                              const isActive = id === activeDoc;
                              const hasError = docHasError(id);
                              return (
                                <button
                                  key={id}
                                  type="button"
                                  role="tab"
                                  aria-selected={isActive}
                                  onClick={() => setActiveDoc(id)}
                                  className={`shrink-0 inline-flex items-center gap-2 min-h-11 px-3.5 rounded-xl border text-sm font-medium cursor-pointer transition-all ${
                                    isActive
                                      ? 'border-slate-900 bg-slate-900 text-white'
                                      : hasError
                                        ? 'border-rose-300 bg-rose-50 text-rose-800'
                                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                  }`}
                                >
                                  {docIsComplete(id) && !hasError ? (
                                    <Check className="w-4 h-4 text-emerald-500" aria-label="complet" />
                                  ) : (
                                    <Icon className="w-4 h-4" aria-hidden="true" />
                                  )}
                                  {SHORT_DOC_NAMES[id]}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {(() => {
                          const docId = multipleDocs ? activeDoc : selectedDocs[0];
                          const d = docs[docId];
                          return (
                            <div key={docId} className="space-y-4 animate-fade-in">
                              <div className="rounded-2xl border border-slate-200">
                                <button
                                  type="button"
                                  onClick={() => setScanOpen(o => !o)}
                                  aria-expanded={scanOpen}
                                  className="w-full flex items-center gap-3 p-3 sm:p-3.5 text-left cursor-pointer"
                                >
                                  <span className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                                    <ScanLine className="w-5 h-5" aria-hidden="true" />
                                  </span>
                                  <span className="flex-1 min-w-0">
                                    <span className="block text-sm font-semibold text-slate-900">Vous avez une photo du document ?</span>
                                    <span className="hidden sm:block text-xs text-slate-500">Nous remplissons les champs pour vous.</span>
                                  </span>
                                  <ChevronDown className={`w-5 h-5 text-slate-500 transition-transform ${scanOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                                </button>
                                {scanOpen && (
                                  <div className="px-3.5 pb-3.5 grid grid-cols-2 gap-3 animate-fade-in">
                                    <PhotoSlot compact id={`${docId}-recto`} label="Recto" preview={d.recto} onChange={url => setLostDocPhoto(docId, 'recto', url)} />
                                    <PhotoSlot compact id={`${docId}-verso`} label="Verso" preview={d.verso} onChange={url => setLostDocPhoto(docId, 'verso', url)} />
                                  </div>
                                )}
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                {!useSharedName && (
                                  <Field
                                    id={`${docId}-ownerName`}
                                    label="Nom complet"
                                    required
                                    error={errors[`${docId}.ownerName`]}
                                    hint="Tel qu'il est écrit sur le document."
                                    className="sm:col-span-2"
                                  >
                                    <input
                                      id={`${docId}-ownerName`}
                                      value={d.ownerName}
                                      onChange={e => updateDoc(docId, { ownerName: e.target.value })}
                                      autoComplete="name"
                                      placeholder="ex. Kouamé Konan Yao"
                                      className={inputClass(!!errors[`${docId}.ownerName`])}
                                    />
                                  </Field>
                                )}
                                {DOC_EXTRA_FIELDS[docId].map(f => {
                                  const errorKey = `${docId}.${f.key}`;
                                  const fieldId = `${docId}-${f.key}`;
                                  return (
                                    <Field key={f.key} id={fieldId} label={f.label} required={f.required} hint={f.hint} error={errors[errorKey]}>
                                      <input
                                        id={fieldId}
                                        type={f.type ?? 'text'}
                                        value={d[f.key] ?? ''}
                                        max={f.type === 'date' ? today() : undefined}
                                        inputMode={f.numeric ? 'numeric' : undefined}
                                        maxLength={f.maxLength}
                                        onChange={e => updateDoc(docId, { [f.key]: e.target.value })}
                                        placeholder={f.placeholder}
                                        className={`${inputClass(!!errors[errorKey])} ${f.key === 'documentNumber' ? 'font-mono' : ''}`}
                                      />
                                    </Field>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    )}

                    {/* ÉTAPE 2 (inventeur) : photos */}
                    {step === 1 && !isLoss && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-3 sm:gap-4">
                          <PhotoSlot id="document-recto-uploader" label="Recto (devant)" preview={recto} error={errors.recto} onChange={url => { setRecto(url); clearError('recto'); }} />
                          <PhotoSlot id="document-verso-uploader" label="Verso (dos)" preview={verso} error={errors.verso} onChange={url => { setVerso(url); clearError('verso'); }} />
                        </div>
                        <p className="text-xs text-slate-500">Photo nette, à plat, sans reflet. Les photos ne sont jamais publiées en entier.</p>

                        <Field id="found-owner-name" label="Nom et prénoms écrits sur la pièce" required error={errors.foundOwnerName}>
                          <input
                            id="found-owner-name"
                            value={foundOwnerName}
                            onChange={e => {
                              setFoundOwnerName(e.target.value);
                              clearError('foundOwnerName');
                            }}
                            placeholder="Kouamé Konan Yao"
                            autoComplete="off"
                            className={inputClass(!!errors.foundOwnerName)}
                          />
                        </Field>
                      </div>
                    )}

                    {/* ÉTAPE 3 : circonstances */}
                    {step === 2 && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-5 gap-4">
                          <Field id="decl-date" label={isLoss ? 'Date de la perte' : 'Date de découverte'} required error={errors.date} className="sm:col-span-2">
                            <input id="decl-date" type="date" value={date} max={today()} onChange={e => { setDate(e.target.value); clearError('date'); }} className={inputClass(!!errors.date)} />
                          </Field>
                          <Field id="decl-place" label={isLoss ? 'Lieu de la perte' : 'Lieu de découverte'} required error={errors.place} className="sm:col-span-3">
                            <input
                              id="decl-place"
                              list="decl-cities"
                              value={place}
                              onChange={e => { setPlace(e.target.value); clearError('place'); }}
                              placeholder="ex. Cocody Saint-Jean, Abidjan"
                              className={inputClass(!!errors.place)}
                            />
                            <datalist id="decl-cities">
                              {[...new Set(POPULAR_CITIES)].map(city => (
                                <option key={city} value={city} />
                              ))}
                            </datalist>
                          </Field>
                        </div>
                        <Field
                          id="decl-description"
                          label={isLoss ? 'Précisions' : 'Description'}
                          required={!isLoss}
                          error={errors.description}
                          hint={isLoss ? 'ex. perdu dans un taxi entre Adjamé et le Plateau.' : undefined}
                        >
                          <textarea
                            id="decl-description"
                            rows={3}
                            value={description}
                            onChange={e => { setDescription(e.target.value); clearError('description'); }}
                            placeholder={isLoss ? '' : "ex. trouvée près de l'arrêt de bus, légèrement rayée au dos."}
                            className={`${inputClass(!!errors.description)} py-3 resize-none`}
                          />
                        </Field>

                        {isLoss && (
                          <Field
                            id="decl-phone"
                            label="Votre numéro de téléphone"
                            required
                            error={errors.ownerPhone}
                            hint="C'est là que nous vous prévenons dès qu'une pièce correspond. Pas besoin de compte pour déclarer."
                          >
                            <input
                              id="decl-phone"
                              inputMode="tel"
                              value={ownerPhone}
                              onChange={e => {
                                setOwnerPhone(e.target.value);
                                clearError('ownerPhone');
                              }}
                              placeholder="07 01 02 03 04"
                              className={`${inputClass(!!errors.ownerPhone)} font-mono`}
                            />
                          </Field>
                        )}

                        <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-sm">
                          {isLoss ? <Search className="w-5 h-5 text-slate-500 shrink-0" aria-hidden="true" /> : <ShieldCheck className="w-5 h-5 text-slate-500 shrink-0" aria-hidden="true" />}
                          <span className="text-slate-700">
                            <span className="text-slate-500">{isLoss ? 'Documents : ' : 'Document : '}</span>
                            <strong className="font-semibold text-slate-900">{summary}</strong>
                            {isLoss
                              ? (useSharedName ? sharedName : docs[selectedDocs[0]].ownerName) && (
                                  <> · {useSharedName ? sharedName : docs[selectedDocs[0]].ownerName}</>
                                )
                              : foundOwnerName && <> · {foundOwnerName}</>}
                          </span>
                        </div>
                      </div>
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Actions : toujours visibles en bas de l'écran */}
              <div className="sticky bottom-0 z-10 flex items-center gap-3 px-5 sm:px-8 py-4 bg-white/95 backdrop-blur border-t border-slate-200 rounded-b-3xl pb-[max(1rem,env(safe-area-inset-bottom))]">
                {step > 0 && (
                  <Button variant="ghost" size="lg" onClick={() => goToStep(step - 1)} className="px-3 sm:px-4" aria-label="Étape précédente">
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                    <span className="hidden xs:inline">Retour</span>
                  </Button>
                )}
                <Button type="submit" size="lg" variant={isLoss ? 'primary' : 'success'} className="flex-1 sm:flex-none sm:ml-auto sm:min-w-56 min-w-0" id="submit-declaration-btn">
                  {!isLastStep ? (
                    <>
                      Continuer
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </>
                  ) : isLoss ? (
                    <>
                      <Search className="hidden xs:block w-4 h-4" aria-hidden="true" />
                      Lancer la recherche
                    </>
                  ) : (
                    <span className="truncate">Activer · 100 FCFA</span>
                  )}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>

      <AnimatePresence>
        {showPayment && (
          <FeePaymentModal
            isPaying={isPaying}
            defaultPhone={currentUser?.phone ?? ''}
            onConfirm={confirmFoundPayment}
            onCancel={() => setShowPayment(false)}
          />
        )}
      </AnimatePresence>
    </section>
  );
}
