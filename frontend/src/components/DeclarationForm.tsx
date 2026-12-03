import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Check, ShieldCheck, Search, PartyPopper } from 'lucide-react';
import { DOCUMENT_CONFIGS } from '../data';
import { User } from '../types';
import Button from './ui/Button';
import { documents, frais } from '../api/klata';
import { ApiError } from '../api/client';
import { telephoneApi, telephoneValide } from '../api/conversion';
import { nomComplet, lieuValide, MESSAGE_DETAILS_MASQUES, MESSAGE_NOM_INCOMPLET } from '../api/recherche';
import { Field, inputClass, DocTypeGrid, PhotoSlot, SHORT_DOC_NAMES, docIcon } from './declaration/formKit';
import FeePaymentModal from './declaration/FeePaymentModal';
import IllustrationVide from './ui/IllustrationVide';
import { MessagesSquare as IcoContact, Smartphone as IcoTelephone, WalletMinimal as IcoPortefeuille } from './ui/icones';
import { PaymentMethod } from './payment/PaymentMethodPicker';
import { CODE_COTE_IVOIRE, LieuInput, PaysSelect, SAUF_COTE_IVOIRE, usePays } from './declaration/localisationKit';

interface DeclarationFormProps {
  /** Situation traitée par la page : perte ou découverte */
  mode: 'PERDANT' | 'INVENTEUR';
  /** Retour à la page d'accueil */
  onBack: () => void;
  /** Libellé du bouton de retour */
  backLabel?: string;
  currentUser: User | null;
  onTriggerAuth: (mode?: 'login' | 'register') => void;
  /** Une déclaration vient d'être enregistrée : l'application recharge les données */
  onDeclared: () => void;
  /** « C'est ma pièce » sur une correspondance trouvée juste après la déclaration de perte */
  onClaim: (foundDecId: string, lossDecId: string) => void;
  /** Type de document présélectionné (réclamation d'une pièce sans perte déclarée) */
  initialDocType?: string;
}

/** Pièce trouvée qui correspond à la perte qu'on vient de déclarer */
interface Match {
  id: string;
  documentTypeId: string;
  foundPlace: string;
  /** Déclaration de perte à utiliser pour la réclamer */
  lossId: string;
}

type FormType = 'PERDANT' | 'INVENTEUR';
type Errors = Record<string, string>;

interface DocData {
  ownerName: string;
  documentNumber: string;
  birthDate: string;
  birthPlace: string;
  /** Né(e) hors de Côte d'Ivoire : le pays de naissance est demandé */
  bornAbroad: boolean;
  /** Code ISO alpha-2 du pays de naissance (bornAbroad) */
  birthCountry: string;
  /** Passeport : code ISO alpha-2 du pays de délivrance */
  issuingCountry: string;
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
const DOC_EXTRA_FIELDS: Record<string, { key: Exclude<keyof DocData, 'bornAbroad'>; label: string; placeholder?: string; type?: 'date'; required?: boolean; hint?: string; numeric?: boolean; maxLength?: number }[]> = {
  cni: [
    { key: 'birthDate', label: 'Date de naissance', type: 'date', required: true },
    { key: 'birthPlace', label: 'Lieu de naissance', placeholder: 'ex. Bouaké', required: true },
    { key: 'documentNumber', label: 'Numéro de CNI', placeholder: 'ex. C01234567890' },
  ],
  passport: [
    { key: 'documentNumber', label: 'Numéro de passeport', placeholder: 'ex. 12AA34567' },
    // Liste des pays indisponible : saisie libre, comme avant le choix dans la liste ISO
    { key: 'extraField1', label: 'Pays de délivrance', placeholder: "ex. Côte d'Ivoire" },
  ],
  license: [
    { key: 'documentNumber', label: 'Numéro de permis', placeholder: 'ex. 12/34567/89' },
    { key: 'extraField1', label: 'Catégorie', placeholder: 'ex. B' },
  ],
  'bank-card': [
    { key: 'documentNumber', label: '4 derniers chiffres', placeholder: 'ex. 4321', numeric: true, maxLength: 4, hint: 'Ne saisissez jamais le numéro complet.' },
    { key: 'extraField1', label: 'Banque', placeholder: 'ex. SGCI, Ecobank, SIB' },
  ],
  // L'attestation remplace la CNI : on la reconnaît aux mêmes informations
  attestation: [
    { key: 'birthDate', label: 'Date de naissance', type: 'date', required: true },
    { key: 'birthPlace', label: 'Lieu de naissance', placeholder: 'ex. Bouaké', required: true },
    { key: 'documentNumber', label: "Numéro de l'attestation" },
  ],
  'carte-grise': [
    { key: 'documentNumber', label: "Numéro d'immatriculation", placeholder: 'ex. 1234 AB 01', required: true, hint: 'La plaque du véhicule.' },
  ],
};

/** Types qui se reconnaissent à la date et au lieu de naissance du titulaire */
const WITH_BIRTH = ['cni', 'attestation'];

/** Libellé du nom selon le document (la carte grise parle de « titulaire ») */
const ownerNameLabel = (docId: string) => (docId === 'carte-grise' ? 'Nom du titulaire' : 'Nom complet');

const emptyDoc = (): DocData => ({
  ownerName: '',
  documentNumber: '',
  birthDate: '',
  birthPlace: '',
  bornAbroad: false,
  birthCountry: '',
  issuingCountry: CODE_COTE_IVOIRE,
  extraField1: '',
  recto: null,
  verso: null,
});
const emptyDocs = () => Object.fromEntries(DOCUMENT_CONFIGS.map(d => [d.id, emptyDoc()])) as Record<string, DocData>;
const today = () => new Date().toISOString().split('T')[0];
/** Pièces qui portent la date de naissance du titulaire (pas la carte grise ni la carte bancaire) */
const AVEC_NAISSANCE = ['cni', 'passport', 'license', 'attestation'];
/** Pièces trouvées dont le numéro est recopié (exigé par le serveur) : il identifie la pièce sans ambiguïté */
const NUMERO_LU: Record<string, string> = {
  cni: "Numéro de la carte d'identité",
  passport: 'Numéro du passeport',
  license: 'Numéro du permis de conduire',
};

/** Message commun aux lieux de perte et de découverte */
const MESSAGE_LIEU = "Indiquez un lieu d'au moins 2 caractères avec au moins une lettre, par exemple « Rue 12, Cocody ».";

const errorText = (error: unknown) => (error instanceof Error ? error.message : 'Une erreur est survenue.');

/** Messages de l'API rattachés aux champs du formulaire */
const API_FIELDS: Record<string, string> = {
  telephone_contact: 'ownerPhone',
  date_perte: 'date',
  date_decouverte: 'date',
  lieu_perte: 'place',
  lieu_decouverte: 'place',
  nom_proprietaire: 'sharedName',
  nom_sur_document: 'foundOwnerName',
  date_naissance: 'birthDate',
  lieu_naissance: 'birthPlace',
  pays_naissance: 'birthCountry',
  // Trouvaille : 'foundIssuingCountry' (voir showApiError)
  pays_delivrance: 'issuingCountry',
  // Trouvaille : 'foundPlate' (voir showApiError)
  numero_document: 'documentNumber',
  description: 'description',
  photo_document: 'recto',
  photo_document_verso: 'verso',
};

export default function DeclarationForm({ mode, onBack, backLabel = "Retour à l'accueil", currentUser, onTriggerAuth, onDeclared, onClaim, initialDocType }: DeclarationFormProps) {
  const formType: FormType = mode;
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const [done, setDone] = useState<Done | null>(null);
  /** Recherche lancée juste après la déclaration de perte */
  const [searching, setSearching] = useState(false);
  /** Pièces déjà signalées au nom déclaré */
  const [foundMatches, setFoundMatches] = useState<Match[]>([]);
  /** La recherche qui suit la déclaration a échoué (au moins pour une pièce) : on ne peut rien affirmer */
  const [searchFailed, setSearchFailed] = useState(false);
  /** Erreur d'envoi, affichée au-dessus des boutons */
  const [submitError, setSubmitError] = useState('');
  const [isSending, setIsSending] = useState(false);

  // Perdant
  const [selectedDocs, setSelectedDocs] = useState<string[]>([initialDocType ?? 'cni']);
  const [docs, setDocs] = useState<Record<string, DocData>>(emptyDocs);
  const [sameName, setSameName] = useState(true);
  const [sharedName, setSharedName] = useState('');
  const [activeDoc, setActiveDoc] = useState(initialDocType ?? 'cni');

  // Inventeur
  const [foundDocTypes, setFoundDocTypes] = useState<string[]>(['cni']);
  const [foundOwnerName, setFoundOwnerName] = useState('');
  const [recto, setRecto] = useState<string | null>(null);
  const [verso, setVerso] = useState<string | null>(null);
  /** Passeport trouvé : code ISO alpha-2 du pays de délivrance */
  const [foundIssuingCountry, setFoundIssuingCountry] = useState(CODE_COTE_IVOIRE);
  /** Carte grise trouvée : immatriculation, exigée par le serveur */
  const [foundPlate, setFoundPlate] = useState('');
  /** Date de naissance inscrite sur la pièce trouvée (facultative) : évite de prévenir un homonyme */
  const [foundBirthDate, setFoundBirthDate] = useState('');
  /** Numéro recopié de chaque pièce trouvée qui en exige un (voir NUMERO_LU) */
  const [foundNumbers, setFoundNumbers] = useState<Record<string, string>>({});
  const [showPayment, setShowPayment] = useState(false);
  const [isPaying, setIsPaying] = useState(false);

  // Commun
  const [date, setDate] = useState(today);
  const [place, setPlace] = useState('');
  const [description, setDescription] = useState('');
  /** Numéro du déclarant : il n'a pas de compte, c'est ce numéro qui le retrouvera */
  const [ownerPhone, setOwnerPhone] = useState(currentUser?.phone ?? '');
  // Le profil peut arriver après l'affichage (page rechargée) : préremplir sans écraser une saisie
  useEffect(() => {
    if (currentUser?.phone) setOwnerPhone(actuel => actuel || currentUser.phone);
  }, [currentUser?.phone]);

  /**
   * Déclarations déjà enregistrées pendant cet envoi : si la suite échoue
   * (autre document, paiement des frais), un nouvel essai ne les recrée pas.
   */
  const createdLosses = useRef<Record<string, { lossId: string; ownerName: string; reference: string }>>({});
  /** Numéros de suivi des pertes qu'on vient de déclarer */
  const [trackingRefs, setTrackingRefs] = useState<string[]>([]);
  const createdFound = useRef<Record<string, string>>({});

  const cardRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  /** Liste ISO des pays : sans elle (API indisponible), les champs de pays restent en saisie libre ou masqués */
  const countryList = usePays();
  const countriesAvailable = countryList.statut !== 'indisponible';

  const isLoss = formType === 'PERDANT';
  const steps = STEPS[formType];
  const isLastStep = step === steps.length - 1;
  const tone = isLoss ? 'accent' : 'success';
  const multipleDocs = selectedDocs.length > 1;
  const useSharedName = multipleDocs && sameName;

  const resetAll = () => {
    createdLosses.current = {};
    createdFound.current = {};
    setStep(0);
    setErrors({});
    setSelectedDocs(['cni']);
    setDocs(emptyDocs());
    setSameName(true);
    setSharedName('');
    setActiveDoc('cni');
    setFoundDocTypes(['cni']);
    setFoundOwnerName('');
    setRecto(null);
    setVerso(null);
    setFoundIssuingCountry(CODE_COTE_IVOIRE);
    setFoundPlate('');
    setFoundBirthDate('');
    setFoundNumbers({});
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

  const validate = (): Errors => {
    const e: Errors = {};
    if (isLoss && step === 1) {
      if (useSharedName && !nomComplet(sharedName)) e.sharedName = MESSAGE_NOM_INCOMPLET;
      selectedDocs.forEach(id => {
        const d = docs[id];
        if (!useSharedName) {
          if (!d.ownerName.trim()) e[`${id}.ownerName`] = 'Indiquez le nom inscrit sur le document.';
          else if (!nomComplet(d.ownerName)) e[`${id}.ownerName`] = MESSAGE_NOM_INCOMPLET;
        }
        if (WITH_BIRTH.includes(id)) {
          if (!d.birthDate) e[`${id}.birthDate`] = 'Indiquez la date de naissance.';
          if (!d.birthPlace.trim()) e[`${id}.birthPlace`] = 'Indiquez le lieu de naissance.';
          else if (!lieuValide(d.birthPlace))
            e[`${id}.birthPlace`] = "Indiquez le lieu de naissance : au moins 2 caractères avec au moins une lettre, par exemple « Bouaké ».";
          if (d.bornAbroad && countriesAvailable && !d.birthCountry)
            e[`${id}.birthCountry`] = 'Choisissez le pays de naissance, ou décochez « Né(e) à l’étranger ».';
        }
        if (id === 'carte-grise' && !d.documentNumber.trim())
          e['carte-grise.documentNumber'] = "Indiquez le numéro d'immatriculation, par exemple 1234 AB 01.";
      });
    }
    if (!isLoss && step === 1) {
      if (!recto) e.recto = 'Ajoutez la photo du recto.';
      if (!verso) e.verso = 'Ajoutez la photo du verso.';
      if (!foundOwnerName.trim()) e.foundOwnerName = 'Recopiez le nom écrit sur la pièce.';
      else if (!nomComplet(foundOwnerName)) e.foundOwnerName = MESSAGE_NOM_INCOMPLET;
      if (foundDocTypes.includes('carte-grise') && !foundPlate.trim())
        e.foundPlate = "Indiquez le numéro d'immatriculation, par exemple 1234 AB 01.";
      foundDocTypes.forEach(typeId => {
        if (NUMERO_LU[typeId] && !(foundNumbers[typeId] ?? '').trim())
          e[`foundNumber.${typeId}`] = 'Recopiez le numéro inscrit sur la pièce.';
      });
      if (foundDocTypes.some(typeId => AVEC_NAISSANCE.includes(typeId)) && !foundBirthDate)
        e.foundBirthDate = 'Recopiez la date de naissance inscrite sur la pièce.';
    }
    if (step === 2) {
      if (isLoss && !telephoneValide(ownerPhone)) e.ownerPhone = 'Numéro ivoirien à 10 chiffres, par exemple 07 01 02 03 04.';
      if (!date) e.date = 'Indiquez une date.';
      if (!place.trim()) e.place = 'Indiquez un lieu, même approximatif.';
      else if (!lieuValide(place)) e.place = MESSAGE_LIEU;
      if (!isLoss && !description.trim()) e.description = "Décrivez brièvement l'endroit et l'état du document.";
    }
    return e;
  };

  /** Place les erreurs de l'API sous les champs concernés, sinon au-dessus des boutons. */
  const showApiError = (error: unknown, docId?: string) => {
    if (error instanceof ApiError && Object.keys(error.champs).length > 0) {
      const byField: Errors = {};
      Object.entries(error.champs).forEach(([champ, messages]) => {
        // Trouvaille : un seul pays de délivrance, commun aux pièces trouvées
        const key =
          !isLoss && champ === 'pays_delivrance'
            ? 'foundIssuingCountry'
            : !isLoss && champ === 'numero_document'
              ? docId && NUMERO_LU[docId] ? `foundNumber.${docId}` : 'foundPlate'
              : !isLoss && champ === 'date_naissance'
                ? 'foundBirthDate'
                : API_FIELDS[champ];
        if (!key) return;
        const perDoc =
          (key === 'sharedName' && !useSharedName) ||
          ['birthDate', 'birthPlace', 'birthCountry', 'issuingCountry', 'documentNumber'].includes(key);
        if (perDoc && !docId) return;
        byField[perDoc ? `${docId}.${key === 'sharedName' ? 'ownerName' : key}` : key] = messages[0];
      });
      if (Object.keys(byField).length > 0) {
        setErrors(byField);
        // Ramène à l'étape du premier champ en erreur (les champs de l'étape 1 passent avant le lieu et la date)
        const step1 = Object.keys(byField).some(
          k =>
            k === 'recto' ||
            k === 'verso' ||
            k === 'foundOwnerName' ||
            k === 'foundIssuingCountry' ||
            k === 'foundPlate' ||
            k === 'foundBirthDate' ||
            k === 'sharedName' ||
            k.includes('.')
        );
        if (step1) setStep(1);
      }
    }
    setSubmitError(errorText(error));
  };

  const submitLoss = async () => {
    setIsSending(true);
    setSubmitError('');
    let saved = false;
    try {
      for (const docId of selectedDocs) {
        if (createdLosses.current[docId]) continue;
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
        const ownerName = useSharedName ? sharedName.trim() : d.ownerName.trim();
        try {
          const perte = await documents.declarerPerte({
            typeDocument: docId,
            nomProprietaire: ownerName,
            numeroDocument: d.documentNumber.trim(),
            dateNaissance: d.birthDate || undefined,
            lieuNaissance: d.birthPlace.trim(),
            // Codes ISO seulement si la liste des pays a été proposée (sinon saisie libre dans extraField1)
            paysDelivrance: docId === 'passport' && countriesAvailable ? d.issuingCountry || undefined : undefined,
            paysNaissance:
              WITH_BIRTH.includes(docId) && d.bornAbroad && countriesAvailable ? d.birthCountry || undefined : undefined,
            infoComplementaire: d.extraField1.trim(),
            datePerte: date,
            lieuPerte: place.trim(),
            description: `${prefix}${description}`.trim(),
            telephoneContact: telephoneApi(ownerPhone),
          });
          createdLosses.current[docId] = { lossId: String(perte.id), ownerName, reference: perte.reference_suivi };
          saved = true;
        } catch (error) {
          setActiveDoc(docId);
          showApiError(error, docId);
          return;
        }
      }
    } finally {
      setIsSending(false);
      if (saved) onDeclared();
    }

    const created = Object.entries(createdLosses.current).map(([docId, c]) => ({ docId, ...c }));
    setTrackingRefs(created.map(c => c.reference).filter(Boolean));
    setDone({ kind: 'loss', count: created.length });
    setFoundMatches([]);
    setSearchFailed(false);
    setSearching(true);
    resetAll();

    // Recherche des pièces déjà signalées trouvées, au nom et au type déclarés
    const matches: Match[] = [];
    let failed = false;
    await Promise.all(
      created.map(async ({ docId, lossId, ownerName }) => {
        try {
          const resultat = await documents.rechercher(ownerName, docId);
          resultat.resultats.forEach(r =>
            matches.push({ id: String(r.id), documentTypeId: r.type_document, foundPlace: r.lieu_decouverte?.trim() ?? '', lossId })
          );
        } catch {
          // Recherche indisponible : la déclaration reste enregistrée, mais on ne peut pas dire qu'aucune pièce n'a été trouvée
          failed = true;
        }
      })
    );
    setFoundMatches(matches);
    setSearchFailed(failed);
    setSearching(false);
  };

  const confirmFoundPayment = async (method: PaymentMethod) => {
    setIsPaying(true);
    setSubmitError('');
    const ownerName = foundOwnerName.trim();
    let saved = false;
    /** Pièce en cours d'enregistrement : une erreur du serveur s'affiche sous son champ */
    let enCours: string | undefined;
    try {
      for (const typeId of foundDocTypes) {
        if (createdFound.current[typeId]) continue;
        enCours = typeId;
        const decouverte = await documents.declarerDecouverte({
          typeDocument: typeId,
          nomSurDocument: ownerName,
          dateDecouverte: date,
          lieuDecouverte: place.trim(),
          description: description.trim(),
          photoRecto: recto ?? undefined,
          photoVerso: verso ?? undefined,
          paysDelivrance: typeId === 'passport' && countriesAvailable ? foundIssuingCountry || undefined : undefined,
          numeroDocument:
            typeId === 'carte-grise' ? foundPlate.trim() : NUMERO_LU[typeId] ? (foundNumbers[typeId] ?? '').trim() : undefined,
          dateNaissance: AVEC_NAISSANCE.includes(typeId) ? foundBirthDate || undefined : undefined,
        });
        createdFound.current[typeId] = String(decouverte.id);
        saved = true;
      }
      enCours = undefined;
      // Frais d'annonce : une seule opération pour toutes les pièces trouvées ensemble
      await frais.payer(foundDocTypes.map(typeId => createdFound.current[typeId]), method);
      setShowPayment(false);
      setDone({ kind: 'found', ownerName, count: foundDocTypes.length });
      resetAll();
    } catch (error) {
      setShowPayment(false);
      showApiError(error, enCours);
      if (Object.keys(createdFound.current).length > 0) {
        setSubmitError(`${errorText(error)} Votre annonce est enregistrée : relancez simplement le paiement.`);
      }
    } finally {
      setIsPaying(false);
      if (saved) onDeclared();
    }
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
    if (isLoss) void submitLoss();
    else setShowPayment(true);
  };

  const docHasError = (docId: string) => Object.keys(errors).some(k => k.startsWith(`${docId}.`));
  const docIsComplete = (docId: string) => {
    const d = docs[docId];
    const nameOk = nomComplet(useSharedName ? sharedName : d.ownerName);
    const birthOk =
      !WITH_BIRTH.includes(docId) ||
      (!!d.birthDate && lieuValide(d.birthPlace) && (!d.bornAbroad || !countriesAvailable || !!d.birthCountry));
    const plateOk = docId !== 'carte-grise' || !!d.documentNumber.trim();
    return nameOk && birthOk && plateOk;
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
              {done.kind === 'loss' && trackingRefs.length > 0 && (
                <p className="mb-6 p-3 bg-slate-50 rounded-2xl text-sm text-slate-700" id="tracking-refs">
                  {trackingRefs.length > 1 ? 'Vos numéros de suivi : ' : 'Votre numéro de suivi : '}
                  <strong className="font-mono text-slate-900 select-all">{trackingRefs.join(', ')}</strong>
                  <span className="block text-xs text-slate-500">Notez-le : il permet de suivre la déclaration sans compte, rubrique « Suivi ».</span>
                </p>
              )}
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
                  {searchFailed && (
                    <p className="mt-2 text-sm text-slate-600" id="declaration-search-partial">
                      La recherche n'a pas pu être faite pour toutes vos pièces. Si une autre pièce à votre nom est
                      déposée, vous serez prévenu par SMS.
                    </p>
                  )}

                  <ul className="mt-6 max-w-sm mx-auto space-y-2 text-left">
                    {foundMatches.map(f => {
                      const Icon = docIcon(f.documentTypeId);
                      return (
                        <li key={f.id} className="p-3.5 bg-emerald-50 rounded-2xl space-y-3">
                          <div className="flex items-center gap-3">
                            <span className="w-10 h-10 rounded-xl bg-white text-emerald-700 flex items-center justify-center shrink-0">
                              <Icon className="w-5 h-5" aria-hidden="true" />
                            </span>
                            <span className="min-w-0">
                              <span className="block font-semibold text-slate-900 truncate">
                                {SHORT_DOC_NAMES[f.documentTypeId] ?? f.documentTypeId}
                              </span>
                              <span className="block text-sm text-slate-600">
                                {f.foundPlace
                                  ? `Trouvée à ${f.foundPlace}`
                                  : currentUser
                                    ? 'Une pièce correspondante a été déposée.'
                                    : MESSAGE_DETAILS_MASQUES}
                              </span>
                            </span>
                          </div>
                          <Button variant="success" className="w-full" onClick={() => onClaim(f.id, f.lossId)}>
                            {currentUser ? "C'est ma pièce, la réclamer" : "C'est ma pièce, m'inscrire pour la récupérer"}
                            <ArrowRight className="w-4 h-4" aria-hidden="true" />
                          </Button>
                        </li>
                      );
                    })}
                  </ul>

                  <div className="mt-8 flex flex-col gap-3 max-w-sm mx-auto">
                    {currentUser && (
                      <Button size="lg" variant="secondary" onClick={onBack}>
                        Voir dans mon espace
                      </Button>
                    )}
                    {!currentUser && (
                      <p className="text-sm text-slate-500">
                        Votre compte se crée avec le numéro que vous venez de laisser. Vous y retrouverez cette
                        déclaration.
                      </p>
                    )}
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
                  {searchFailed ? (
                    <p className="mt-2 text-slate-600" id="declaration-search-failed">
                      Nous n'avons pas pu vérifier tout de suite si votre pièce a déjà été rapportée. Votre déclaration
                      est bien enregistrée : dès qu'une pièce à votre nom correspond, vous êtes prévenu par SMS.
                    </p>
                  ) : (
                    <p className="mt-2 text-slate-600">
                      Votre pièce n'a pas encore été signalée. La recherche continue jour et nuit : dès qu'une pièce à
                      votre nom est déposée, vous êtes prévenu par SMS.
                    </p>
                  )}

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
            <div className="px-5 sm:px-10 pt-8 pb-7 sm:py-10">
              <IllustrationVide sujet="trouve" />
              <div className="text-center">
                <p className="mt-4 text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">Avant de déclarer</p>
                <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">Connectez-vous pour continuer</h2>
              </div>

              <ul className="mt-6 max-w-md mx-auto rounded-3xl bg-slate-50 divide-y divide-slate-200/70">
                {[
                  { icone: IcoContact, texte: 'Le propriétaire peut vous retrouver' },
                  { icone: IcoPortefeuille, texte: 'Votre récompense arrive sur votre Mobile Money' },
                  { icone: IcoTelephone, texte: 'Un code par SMS, sans mot de passe' },
                ].map(({ icone: Icone, texte }) => (
                  <li key={texte} className="flex items-center gap-3.5 px-4 py-3.5">
                    <span className="w-10 h-10 rounded-xl bg-white text-emerald-700 flex items-center justify-center shrink-0 shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
                      <Icone className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <span className="text-sm font-medium text-slate-800">{texte}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-7 max-w-md mx-auto space-y-3">
                <button
                  type="button"
                  onClick={() => onTriggerAuth('login')}
                  id="form-inventeur-login-btn"
                  className="w-full inline-flex items-center justify-center gap-2 h-13 min-h-12 px-6 rounded-full bg-gradient-to-b from-[#1D3A8A] to-[#0A2463] text-white text-[15px] font-semibold shadow-[0_10px_22px_-10px_rgba(10,36,99,0.65)] hover:brightness-110 active:scale-[0.99] transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700"
                >
                  <IcoTelephone className="w-5 h-5" aria-hidden="true" />
                  Se connecter avec mon numéro
                </button>
                <p className="text-center text-sm text-slate-500">
                  Pas encore de compte ?{' '}
                  <button
                    type="button"
                    onClick={() => onTriggerAuth('register')}
                    className="min-h-11 font-semibold text-indigo-800 hover:text-indigo-950 underline-offset-4 hover:underline cursor-pointer"
                  >
                    Créer un compte
                  </button>
                </p>
              </div>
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
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                {!useSharedName && (
                                  <Field
                                    id={`${docId}-ownerName`}
                                    label={ownerNameLabel(docId)}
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

                                  // Passeport : pays choisi dans la liste ISO ; sans elle, saisie libre (champ ci-dessous)
                                  if (docId === 'passport' && f.key === 'extraField1' && countriesAvailable) {
                                    const countryId = `${docId}-issuingCountry`;
                                    const countryError = errors[`${docId}.issuingCountry`];
                                    return (
                                      <Field key={f.key} id={countryId} label="Pays de délivrance" error={countryError}>
                                        <PaysSelect
                                          id={countryId}
                                          value={d.issuingCountry}
                                          onChange={code => updateDoc(docId, { issuingCountry: code })}
                                          pays={countryList.pays}
                                          hasError={!!countryError}
                                          describedBy={countryError ? `${countryId}-error` : undefined}
                                        />
                                      </Field>
                                    );
                                  }

                                  // Lieu de naissance : suggestions en Côte d'Ivoire, ou pays de naissance si né(e) à l'étranger
                                  if (f.key === 'birthPlace') {
                                    const countryId = `${docId}-birthCountry`;
                                    const countryError = errors[`${docId}.birthCountry`];
                                    return (
                                      <React.Fragment key={f.key}>
                                        <div>
                                          <Field
                                            id={fieldId}
                                            label={d.bornAbroad ? 'Ville de naissance' : f.label}
                                            required={f.required}
                                            hint={d.bornAbroad ? 'Telle qu’elle figure sur le document.' : undefined}
                                            error={errors[errorKey]}
                                          >
                                            <LieuInput
                                              id={fieldId}
                                              value={d.birthPlace}
                                              onChange={texte => updateDoc(docId, { birthPlace: texte })}
                                              suggestions={!d.bornAbroad}
                                              hasError={!!errors[errorKey]}
                                              describedBy={errors[errorKey] ? `${fieldId}-error` : undefined}
                                              placeholder={d.bornAbroad ? 'ex. Ouagadougou' : f.placeholder}
                                            />
                                          </Field>
                                          {countriesAvailable && (
                                            <label className="mt-1 flex items-center gap-3 min-h-11 cursor-pointer">
                                              <input
                                                type="checkbox"
                                                id={`${docId}-bornAbroad`}
                                                checked={d.bornAbroad}
                                                onChange={e =>
                                                  updateDoc(docId, { bornAbroad: e.target.checked, birthCountry: '' })
                                                }
                                                className="w-5 h-5 rounded accent-indigo-600 cursor-pointer"
                                              />
                                              <span className="text-sm text-slate-800">Né(e) à l’étranger</span>
                                            </label>
                                          )}
                                        </div>
                                        {d.bornAbroad && countriesAvailable && (
                                          <Field id={countryId} label="Pays de naissance" required error={countryError}>
                                            <PaysSelect
                                              id={countryId}
                                              value={d.birthCountry}
                                              onChange={code => updateDoc(docId, { birthCountry: code })}
                                              pays={countryList.pays}
                                              exclure={SAUF_COTE_IVOIRE}
                                              hasError={!!countryError}
                                              describedBy={countryError ? `${countryId}-error` : undefined}
                                            />
                                          </Field>
                                        )}
                                      </React.Fragment>
                                    );
                                  }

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

                        {foundDocTypes.filter(typeId => NUMERO_LU[typeId]).map(typeId => (
                          <Field
                            key={typeId}
                            id={`found-number-${typeId}`}
                            label={NUMERO_LU[typeId]}
                            required
                            error={errors[`foundNumber.${typeId}`]}
                            hint="Recopiez-le tel qu’il est écrit sur la pièce."
                          >
                            <input
                              id={`found-number-${typeId}`}
                              value={foundNumbers[typeId] ?? ''}
                              onChange={e => {
                                const valeur = e.target.value;
                                setFoundNumbers(n => ({ ...n, [typeId]: valeur }));
                                clearError(`foundNumber.${typeId}`);
                              }}
                              autoComplete="off"
                              spellCheck={false}
                              className={inputClass(!!errors[`foundNumber.${typeId}`])}
                            />
                          </Field>
                        ))}

                        {foundDocTypes.some(t => AVEC_NAISSANCE.includes(t)) && (
                          <Field
                            id="found-birth-date"
                            label="Date de naissance inscrite sur la pièce"
                            required
                            error={errors.foundBirthDate}
                            hint="Elle évite de prévenir une autre personne qui porte le même nom."
                          >
                            <input
                              id="found-birth-date"
                              type="date"
                              value={foundBirthDate}
                              max={today()}
                              onChange={e => {
                                setFoundBirthDate(e.target.value);
                                clearError('foundBirthDate');
                              }}
                              className={inputClass(!!errors.foundBirthDate)}
                            />
                          </Field>
                        )}

                        {foundDocTypes.includes('passport') && countriesAvailable && (
                          <Field
                            id="found-issuingCountry"
                            label={foundDocTypes.length > 1 ? 'Pays de délivrance du passeport' : 'Pays de délivrance'}
                            error={errors.foundIssuingCountry}
                            hint="Il figure sur la page d’identité du passeport."
                          >
                            <PaysSelect
                              id="found-issuingCountry"
                              value={foundIssuingCountry}
                              onChange={code => {
                                setFoundIssuingCountry(code);
                                clearError('foundIssuingCountry');
                              }}
                              pays={countryList.pays}
                              hasError={!!errors.foundIssuingCountry}
                              describedBy={errors.foundIssuingCountry ? 'found-issuingCountry-error' : undefined}
                            />
                          </Field>
                        )}

                        {foundDocTypes.includes('carte-grise') && (
                          <Field
                            id="found-plate"
                            label={foundDocTypes.length > 1 ? "Immatriculation sur la carte grise" : "Numéro d'immatriculation"}
                            required
                            error={errors.foundPlate}
                            hint="La plaque du véhicule, inscrite sur la carte grise."
                          >
                            <input
                              id="found-plate"
                              value={foundPlate}
                              onChange={e => {
                                setFoundPlate(e.target.value);
                                clearError('foundPlate');
                              }}
                              placeholder="ex. 1234 AB 01"
                              autoComplete="off"
                              className={`${inputClass(!!errors.foundPlate)} font-mono`}
                            />
                          </Field>
                        )}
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
                            {/* Villes, communes et sous-préfectures de Côte d'Ivoire (saisie libre acceptée) */}
                            <LieuInput
                              id="decl-place"
                              value={place}
                              onChange={texte => { setPlace(texte); clearError('place'); }}
                              hasError={!!errors.place}
                              describedBy={errors.place ? 'decl-place-error' : undefined}
                              placeholder="ex. Cocody Saint-Jean, Abidjan"
                            />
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

              {submitError && (
                <p className="mx-5 sm:mx-8 mb-4 p-3 bg-rose-50 text-rose-800 text-sm rounded-xl" role="alert">
                  {submitError}
                </p>
              )}

              {/* Actions : toujours visibles en bas de l'écran */}
              <div data-actions-collantes className="sticky bottom-0 z-10 flex items-center gap-3 px-5 sm:px-8 py-4 bg-white/95 backdrop-blur border-t border-slate-200 rounded-b-3xl pb-[max(1rem,env(safe-area-inset-bottom))]">
                {step > 0 && (
                  <Button variant="ghost" size="lg" onClick={() => goToStep(step - 1)} className="px-3 sm:px-4" aria-label="Étape précédente">
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                    <span className="hidden xs:inline">Retour</span>
                  </Button>
                )}
                <Button type="submit" size="lg" disabled={isSending} variant={isLoss ? 'primary' : 'success'} className="flex-1 sm:flex-none sm:ml-auto sm:min-w-56 min-w-0" id="submit-declaration-btn">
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
            count={foundDocTypes.length}
            onConfirm={confirmFoundPayment}
            onCancel={() => setShowPayment(false)}
          />
        )}
      </AnimatePresence>
    </section>
  );
}
