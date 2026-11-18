import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  X,
  Coins,
  Landmark,
  FileText,
  Search,
  Hourglass,
  HandHeart,
  CalendarClock,
  Star,
  Sparkles,
  ShieldCheck,
  Wallet,
  FileSearch,
  Inbox,
  FileQuestionMark,
  HandHelping,
  MessagesSquare,
  WalletMinimal,
  MapPin,
  CalendarDays,
  ChevronRight,
  ScrollText,
  UserX,
  UserRound,
  EyeOff,
  BellRing,
  BadgeCheck,
  ArrowDownLeft,
  ArrowUpRight,
  Smartphone,
  Pencil,
  Trash2,
  Settings,
  LogOut,
} from '../ui/icones';
import { User, Demande, DeclarationPerte, DeclarationDecouverte, Position } from '../../types';
import { useTarifs } from '../../lib/tarifs';
import { argent, commissariat, compte, documents, dossiers, frais, temoignages } from '../../api/klata';
import { ApiNotification, ApiPropositionPack } from '../../api/types';
import NotificationsList from './NotificationsList';
import { QRCodeSVG } from 'qrcode.react';
import { ApiError } from '../../api/client';
import { dateFr, dateIso, telephoneApi, telephoneValide } from '../../api/conversion';
import Button from '../ui/Button';
import { Field, inputClass, PhotoSlot, SHORT_DOC_NAMES, docIcon } from '../declaration/formKit';
import { LogoWatermark } from '../ui/Logo';
import TestimonialForm from '../TestimonialForm';
import PhotoCarousel, { CarouselPhoto } from './PhotoCarousel';
import IllustrationVide from '../ui/IllustrationVide';
import PhotoSignee, { useRechargementPartage } from '../ui/PhotoSignee';
import { Withdrawal, WithdrawMethod, WITHDRAW_METHODS, MIN_WITHDRAWAL, methodName } from '../inventor/withdrawals';
import FeePaymentModal from '../declaration/FeePaymentModal';
import PaymentModal from '../payment/PaymentModal';
import PaymentMethodPicker, {
  PaymentMethod,
  lastPaymentMethod,
  paymentMethodName,
  rememberPaymentMethod,
} from '../payment/PaymentMethodPicker';
import { appointmentLabel, depositSlots } from '../inventor/depositSlots';
import { StationOption } from '../commissariat/stations';
import { positionIn, myOwnerDossiers, myFinderDossiers, myDossiers, myFoundDeclarations, myLossDeclarations, stepOf } from '../../lib/dossiers';

export type SpaceView =
  | 'home'
  | 'requests'
  | 'matches'
  | 'wallet'
  | 'withdraw'
  | 'payments'
  | 'pay'
  | 'notifications'
  | 'lost'
  | 'found'
  | 'account'
  | 'settings';

interface MySpaceProps {
  view?: SpaceView;
  onBack?: () => void;
  /** CGU, données personnelles, anti-fraude : le pied de page n'est pas affiché une fois connecté */
  onOpenLegal?: () => void;
  /** Déconnexion, proposée en bas de la page Compte */
  onLogout?: () => void;
  currentUser: User;
  demandes: Demande[];
  setDemandes: React.Dispatch<React.SetStateAction<Demande[]>>;
  lossDeclarations: DeclarationPerte[];
  foundDeclarations: DeclarationDecouverte[];
  withdrawals: Withdrawal[];
  setWithdrawals: React.Dispatch<React.SetStateAction<Withdrawal[]>>;
  payingDemandeId?: string | null;
  onStartPayment?: (demandeId: string) => void;
  setActiveSection: (section: string) => void;
  /** Postes où déposer la pièce */
  stations: StationOption[];
  /** Recharge les postes s'ils n'ont pas pu être chargés */
  onReloadStations: () => Promise<void>;
  /** Solde calculé par KLATA (récompenses libérées moins les retraits) */
  wallet: Wallet | null;
  /** Recharge les dossiers, déclarations et le portefeuille après une action */
  onRefresh: () => Promise<void>;
  /** Pièces trouvées qui correspondent à mes pertes, pas encore réclamées */
  pendingMatches: PendingMatch[];
  /** « C'est ma pièce » sur une de ces correspondances */
  onClaim: (foundDecId: string, lossId: string) => void;
  notifications: ApiNotification[];
  onReadNotifications: () => void;
  /** Profil mis à jour (pièce d'identité envoyée) */
  onUserUpdated: (user: User) => void;
  /** Compte supprimé : l'application déconnecte et revient à l'accueil */
  onAccountDeleted: () => void;
  /** Message de bienvenue après rattachement des déclarations */
  notice?: string;
  onDismissNotice?: () => void;
}

export interface PendingMatch {
  foundDecId: string;
  lossId: string;
  documentTypeId: string;
  foundPlace: string;
  foundDate: string;
}

export interface Wallet {
  available: number;
  upcoming: number;
  earned: number;
  withdrawn: number;
  minimum: number;
}

const fcfa = (n: number) => `${n.toLocaleString('fr-FR')} FCFA`;

const errorText = (error: unknown) => (error instanceof Error ? error.message : 'Une erreur est survenue.');

/** Cache tout sauf les trois derniers caractères, tant que la récompense n'est pas consignée. */
const maskValue = (value?: string) => {
  if (!value) return '—';
  const clean = value.trim();
  if (clean.length <= 3) return '•••';
  return '•'.repeat(Math.max(3, clean.length - 3)) + clean.slice(-3);
};

const initials = (name: string) =>
  name
    .split(' ')
    .slice(0, 2)
    .map(part => part[0])
    .join('')
    .toUpperCase();

/** Numéro ivoirien lisible : +225 07 68 35 92 82 */
const telephoneLisible = (valeur: string) => {
  const chiffres = valeur.replace(/\D/g, '');
  if (chiffres.startsWith('225') && chiffres.length === 13) {
    return `+225 ${chiffres.slice(3).replace(/(\d{2})(?=\d)/g, '$1 ')}`;
  }
  return valeur;
};

type Ton = 'amber' | 'emerald' | 'indigo' | 'slate' | 'navy';

const TONS: Record<Ton, string> = {
  amber: 'bg-amber-50 text-amber-800',
  emerald: 'bg-emerald-50 text-emerald-800',
  indigo: 'bg-indigo-50 text-indigo-800',
  slate: 'bg-slate-100 text-slate-600',
  navy: 'bg-[#0A2463] text-white',
};

/** Étiquette de statut : une couleur, un mot. */
function StatusChip({ tone, pulse, children }: { tone: Ton; pulse?: boolean; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${TONS[tone]}`}>
      <span className={`w-1.5 h-1.5 rounded-full bg-current ${pulse ? 'animate-pulse' : ''}`} aria-hidden="true" />
      {children}
    </span>
  );
}

/** Action discrète : un rond, une icône, le mot lu par les lecteurs d'écran et affiché au survol. */
function IconAction({
  icon: Icon,
  label,
  danger,
  ...props
}: { icon: React.ElementType; label: string; danger?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={`w-11 h-11 shrink-0 rounded-full flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${
        danger ? 'bg-rose-50 text-rose-600 hover:bg-rose-100' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
      }`}
    >
      <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
    </button>
  );
}

/** Grand montant : le chiffre en avant, le « F » plus petit et un peu écarté (comme sur une appli bancaire). */
function MontantTitre({ valeur }: { valeur: number }) {
  return (
    <>
      {valeur.toLocaleString('fr-FR').replace(/ /g, ' ')}
      <span className="ml-[0.25em] text-[0.4em] font-semibold tracking-normal opacity-70">FCFA</span>
    </>
  );
}

/** Titre de section, avec le nombre d'éléments. */
function SectionTitle({ children, count }: { children: React.ReactNode; count?: number }) {
  return (
    <div className="flex items-center justify-between gap-3 px-1">
      <h2 className="text-base font-semibold text-slate-900 tracking-tight">{children}</h2>
      {count !== undefined && (
        <span className="min-w-7 h-7 px-2 rounded-full bg-slate-200/70 text-xs font-semibold text-slate-600 flex items-center justify-center">
          {count}
        </span>
      )}
    </div>
  );
}

const statutTrouvaille = (f: DeclarationDecouverte): { tone: Ton; label: string; pulse?: boolean } => {
  if (!f.isFeePaid) return { tone: 'navy', label: 'Non activée' };
  if (f.status === 'En attente') return { tone: 'emerald', label: 'En ligne', pulse: true };
  if (f.status === 'Matché') return { tone: 'indigo', label: 'Réclamée' };
  if (f.status === 'Clôturé') return { tone: 'slate', label: 'Clôturée' };
  return { tone: 'slate', label: f.status };
};

const statutPerte = (l: DeclarationPerte): { tone: Ton; label: string; pulse?: boolean } => {
  if (l.status === 'En recherche') return { tone: 'indigo', label: 'En recherche', pulse: true };
  if (l.status === 'Correspondance trouvée') return { tone: 'emerald', label: 'Retrouvée' };
  if (l.status === 'Clôturé') return { tone: 'slate', label: 'Clôturée' };
  return { tone: 'amber', label: l.status };
};

const STEP_ICONS = [Search, Coins, Landmark, Check];

function StepTrack({ step }: { step: number }) {
  return (
    <ol className="flex items-center gap-1" aria-label={`Étape ${step} sur 4`}>
      {STEP_ICONS.map((Icon, i) => {
        const index = i + 1;
        const done = index <= step;
        return (
          <li key={index} className="flex items-center gap-1 flex-1 last:flex-none">
            <span
              className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                done ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
            </span>
            {index < 4 && <span className={`h-0.5 flex-1 rounded ${index < step ? 'bg-emerald-600' : 'bg-slate-200'}`} />}
          </li>
        );
      })}
    </ol>
  );
}

/** Étiquette de position : ce dossier me concerne comme propriétaire ou comme inventeur. */
function PositionTag({ position }: { position: Position }) {
  const owner = position === 'PROPRIETAIRE';
  return (
    <span
      className={`shrink-0 text-xs font-semibold px-2.5 py-1 rounded-full ${
        owner ? 'bg-accent-50 text-accent-800' : 'bg-emerald-50 text-emerald-800'
      }`}
    >
      {owner ? 'Pièce perdue' : 'Pièce trouvée'}
    </span>
  );
}

export default function MySpace({
  view = 'home',
  onBack,
  onOpenLegal,
  onLogout,
  currentUser,
  demandes,
  setDemandes,
  lossDeclarations,
  foundDeclarations,
  withdrawals,
  setWithdrawals,
  payingDemandeId,
  onStartPayment,
  setActiveSection,
  stations,
  onReloadStations,
  wallet,
  onRefresh,
  pendingMatches,
  onClaim,
  notifications,
  onReadNotifications,
  onUserUpdated,
  onAccountDeleted,
  notice,
  onDismissNotice,
}: MySpaceProps) {
  const { tarifDe } = useTarifs();
  /** Montants du dossier : ceux fixés par KLATA, à défaut la grille en vigueur du type de document. */
  const rewardFor = (demande: Demande) => {
    const pricing = tarifDe(demande.docName);
    return {
      total: demande.rewardAmount || pricing.rewardAmount,
      share: demande.inventeurPaidAmount || pricing.inventorShare,
    };
  };

  // Rendez-vous de dépôt
  const [planFor, setPlanFor] = useState<Demande | null>(null);
  const [planStation, setPlanStation] = useState<StationOption | null>(null);
  const [planSaving, setPlanSaving] = useState(false);
  const [showAllStations, setShowAllStations] = useState(false);
  /** Ville choisie pour le dépôt (d'autres villes s'ouvriront après Abidjan) */
  const cities = [...new Set(stations.map(s => s.city).filter(Boolean))] as string[];
  const [planCity, setPlanCity] = useState('');
  const cityStations = planCity ? stations.filter(s => s.city === planCity) : stations;
  const [stationsError, setStationsError] = useState(false);

  const reloadStations = () => {
    setStationsError(false);
    onReloadStations().catch(() => setStationsError(true));
  };
  /** Action en cours sur un dossier (accorder, refuser) et son erreur */
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [planDate, setPlanDate] = useState('');
  const [planTime, setPlanTime] = useState('');

  /**
   * Jours fériés (AAAA-MM-JJ) à écarter des créneaux, chargés à la première ouverture
   * de la fenêtre. En cas d'échec, on propose les jours comme avant, sans les écarter.
   */
  const [holidays, setHolidays] = useState<string[] | null>(null);
  useEffect(() => {
    if (!planFor || holidays !== null) return;
    let active = true;
    commissariat
      .creneaux()
      .then(reponse => {
        if (active) setHolidays(Array.isArray(reponse.jours_feries) ? reponse.jours_feries : []);
      })
      .catch(() => {
        // Liste indisponible : un nouvel essai aura lieu à la prochaine ouverture
      });
    return () => {
      active = false;
    };
  }, [planFor, holidays]);

  /** Jours et heures encore possibles pour ce dossier et ce poste */
  const planSlots = planFor ? depositSlots(planFor.depositDeadlineIso, planStation?.openWeekend ?? false, new Date(), holidays ?? []) : [];
  const planDay = planSlots.find(slot => slot.date === planDate);
  const [planError, setPlanError] = useState('');

  const [reviewFor, setReviewFor] = useState<Demande | null>(null);
  /** Déclaration de document trouvé affichée en détail */
  const [voirTrouveId, setVoirTrouveId] = useState<string | null>(null);
  /** Déclaration de perte affichée en détail */
  const [voirPerteId, setVoirPerteId] = useState<string | null>(null);
  /** Photo agrandie : dossier et rang dans son carrousel (l'adresse est relue, elle change quand le lien signé est renouvelé) */
  const [zoomPhoto, setZoomPhoto] = useState<{ dossierId: string; index: number } | null>(null);
  /** Liens de photos expirés : un seul rechargement de l'espace pour toutes les photos à l'écran */
  const renouvelerPhotos = useRechargementPartage(onRefresh);

  // Paiement
  const [payError, setPayError] = useState('');
  /** Pourboire facultatif, versé en entier à la personne qui a trouvé la pièce */
  const [tip, setTip] = useState(0);
  /** Opérateur choisi pour payer la récompense (le dernier utilisé, proposé par défaut) */
  const [payMethod, setPayMethod] = useState<PaymentMethod | null>(lastPaymentMethod);
  /** Annonce dont on paie les frais d'activation */
  const [feeFor, setFeeFor] = useState<string | null>(null);
  const [feeBusy, setFeeBusy] = useState(false);
  const [feeError, setFeeError] = useState('');
  /** Pack à payer : proposition à créer, ou pack déjà créé */
  const [packToPay, setPackToPay] = useState<{ offer: { dossiers: number[] } | null; lotId?: string; amount?: number } | null>(null);

  // Pièce d'identité, exigée avant un retrait
  const [idRecto, setIdRecto] = useState<string | null>(null);
  const [idVerso, setIdVerso] = useState<string | null>(null);
  const [idSending, setIdSending] = useState(false);
  const [idError, setIdError] = useState('');
  const [isPaying, setIsPaying] = useState(false);
  const [payDone, setPayDone] = useState(false);

  // Retrait
  const [wAmount, setWAmount] = useState('');
  const [wMethod, setWMethod] = useState<WithdrawMethod>('wave');
  const [wPhone, setWPhone] = useState(currentUser.phone ?? '');
  const [wError, setWError] = useState<Record<string, string>>({});
  const [wDone, setWDone] = useState<Withdrawal | null>(null);
  const [wSending, setWSending] = useState(false);
  /** Retrait vers un autre numéro : code SMS envoyé au téléphone du compte */
  const [wCode, setWCode] = useState('');
  const [wCodeSent, setWCodeSent] = useState(false);
  const [wCodeSending, setWCodeSending] = useState(false);
  const [wCodeInfo, setWCodeInfo] = useState('');
  /** Le backend a exigé un code pour ce numéro */
  const [wCodeRequired, setWCodeRequired] = useState(false);

  // Pack : pièces trouvées par une même personne, payées en une fois
  const [packOffers, setPackOffers] = useState<ApiPropositionPack[]>([]);
  const [packBusy, setPackBusy] = useState(false);
  const [packError, setPackError] = useState('');

  /** Déclaration en cours de modification (circonstances et précisions) */
  const [editing, setEditing] = useState<
    { kind: 'loss' | 'found'; id: string; date: string; place: string; description: string } | null
  >(null);
  const [editError, setEditError] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  /** Déclaration, dossier ou pack en cours d'action (suppression, retrait, activation) */
  const [pendingId, setPendingId] = useState<string | null>(null);

  // Suppression du compte : confirmation dans la page
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const deleteAccount = async () => {
    setDeleting(true);
    setDeleteError('');
    try {
      await compte.supprimer();
      onAccountDeleted();
    } catch (error) {
      // Message du serveur tel quel (dossier en cours, retrait en attente, solde non nul)
      setDeleteError(errorText(error));
      setDeleting(false);
    }
  };

  /** Message affiché en haut de l'espace (avis envoyé, pack payé…) */
  const [spaceNotice, setSpaceNotice] = useState('');

  useEffect(() => {
    if (view !== 'matches') return;
    dossiers
      .propositionsPack()
      .then(setPackOffers)
      .catch(() => setPackOffers([]));
  }, [view, demandes]);

  const mine = myDossiers(demandes, currentUser);
  const asOwner = myOwnerDossiers(demandes, currentUser);
  const asFinder = myFinderDossiers(demandes, currentUser);
  const myFound = myFoundDeclarations(foundDeclarations, currentUser);
  const myLosses = myLossDeclarations(lossDeclarations, currentUser);

  // Demandes d'accès que je dois traiter sur mes pièces trouvées
  const accessRequests = asFinder.filter(d => d.status === 'pending');
  // Mes pièces retrouvées, côté propriétaire
  const myMatches = asOwner.filter(d => !d.isPaid && !d.isReleased);

  const received = asFinder.filter(d => d.isReleased).reduce((sum, d) => sum + rewardFor(d).share, 0);
  const toReceive = asFinder.filter(d => d.isPaid && !d.isReleased).reduce((sum, d) => sum + rewardFor(d).share, 0);
  const paidOut = asOwner.filter(d => d.isPaid).reduce((sum, d) => sum + rewardFor(d).total, 0);
  const toPay = asOwner.filter(d => d.accessGranted && !d.isPaid).reduce((sum, d) => sum + rewardFor(d).total, 0);
  const withdrawn = withdrawals.filter(w => w.status !== 'rejete').reduce((sum, w) => sum + w.amount, 0);
  // Le solde fait foi côté KLATA (retraits en cours déduits)
  const balance = wallet ? wallet.available : Math.max(0, received - withdrawn);
  const minWithdrawal = wallet?.minimum || MIN_WITHDRAWAL;

  const payingDemande = demandes.find(d => d.id === payingDemandeId) ?? null;
  /** Récompense sans l'ancien pourboire, plus celui choisi maintenant */
  const payTotal = payingDemande ? rewardFor(payingDemande).total - (payingDemande.tip ?? 0) + tip : 0;

  /**
   * Les photos à montrer pour un dossier : la pièce concernée, recto et verso,
   * puis les autres pièces trouvées en même temps par la même personne.
   */
  const photosOf = (dossier: Demande): CarouselPhoto[] => {
    const piece = foundDeclarations.find(f => f.id === dossier.foundDecId);
    const autres = foundDeclarations.filter(
      f =>
        f.id !== dossier.foundDecId &&
        piece &&
        f.finderPhone &&
        f.finderPhone === piece.finderPhone &&
        f.ownerName.trim().toLowerCase() === piece.ownerName.trim().toLowerCase()
    );

    const pieces = piece ? [piece, ...autres] : autres;
    const photos: CarouselPhoto[] = [];

    pieces.forEach(p => {
      const nom = SHORT_DOC_NAMES[p.documentTypeId] ?? p.documentTypeId;
      if (p.photoUrl) photos.push({ url: p.photoUrl, label: `${nom} · Recto` });
      if (p.photoVersoUrl) photos.push({ url: p.photoVersoUrl, label: `${nom} · Verso` });
    });

    return photos.length > 0 ? photos : [{ label: 'Photo non fournie' }];
  };

  const zoomDossier = zoomPhoto ? demandes.find(d => d.id === zoomPhoto.dossierId) : undefined;
  const zoomCible = zoomDossier && zoomPhoto ? photosOf(zoomDossier)[zoomPhoto.index] : undefined;
  const zoomUrl = zoomCible?.url ? { url: zoomCible.url, label: zoomCible.label } : null;
  const voirTrouve = voirTrouveId ? myFound.find(f => f.id === voirTrouveId) : undefined;
  const voirPerte = voirPerteId ? myLosses.find(l => l.id === voirPerteId) : undefined;

  // Changer de page (onglet, retour…) ferme toute fenêtre restée ouverte
  useEffect(() => {
    setFeeFor(null);
    setPackToPay(null);
    setPlanFor(null);
    setReviewFor(null);
    setEditing(null);
    setVoirTrouveId(null);
    setVoirPerteId(null);
    setZoomPhoto(null);
  }, [view]);

  const isHome = view === 'home';

  // Le compte peut ne pas encore avoir de nom : on salue alors avec le numéro, bien présenté
  const salutation = (() => {
    const nom = (currentUser.fullName ?? '').trim();
    if (!nom || /^[+\d\s().-]+$/.test(nom)) {
      return { nom: telephoneLisible(currentUser.phone || nom), initiales: null as string | null };
    }
    const mots = nom.split(/\s+/);
    return { nom: mots[0], initiales: mots.slice(0, 2).map(m => m[0]).join('').toUpperCase() };
  })();

  // ---------------------------------------------------------------- actions

  /** L'inventeur ouvre — ou refuse — l'accès à la photo de la pièce. */
  const answerAccess = async (id: string, grant: boolean) => {
    setBusyId(id);
    setActionError('');
    try {
      await (grant ? dossiers.accorder(id) : dossiers.refuser(id));
      await onRefresh();
    } catch (error) {
      setActionError(errorText(error));
    } finally {
      setBusyId(null);
    }
  };

  const openPlan = (demande: Demande) => {
    setPlanFor(demande);
    setPlanStation(stations.find(c => c.id === demande.plannedDepositStationId) ?? null);
    setShowAllStations(false);
    if (stations.length === 0) reloadStations();
    setPlanDate(demande.plannedDepositDate ?? '');
    setPlanTime(demande.plannedDepositTime ?? '');
    setPlanError('');
  };

  const confirmPlan = async () => {
    if (!planFor) return;
    if (!planStation) return setPlanError('Choisissez le commissariat.');
    // Le jour enregistré peut ne plus être proposé (passé, férié, poste fermé le week-end)
    if (!planDate || !planDay) return setPlanError('Choisissez le jour.');
    if (!planTime || !planDay.times.includes(planTime)) return setPlanError("Choisissez l'heure.");

    setPlanSaving(true);
    setPlanError('');
    try {
      await dossiers.planifierDepot(planFor.id, planStation.id, dateIso(planDate), planTime);
      await onRefresh();
      setPlanFor(null);
    } catch (error) {
      setPlanError(errorText(error));
    } finally {
      setPlanSaving(false);
    }
  };

  const submitPayment = async () => {
    if (!payingDemande || !payMethod) return;
    setPayError('');
    setIsPaying(true);
    rememberPaymentMethod(payMethod);
    try {
      await dossiers.payerRecompense(payingDemande.id, payMethod, tip);
      await onRefresh();
      setPayDone(true);
    } catch (error) {
      setPayError(errorText(error));
    } finally {
      setIsPaying(false);
    }
  };

  /** Le numéro saisi n'est pas celui du compte : un code SMS est exigé */
  const otherNumber =
    wCodeRequired || (telephoneValide(wPhone) && telephoneApi(wPhone) !== telephoneApi(currentUser.phone ?? ''));

  const sendWithdrawalCode = async () => {
    setWCodeSending(true);
    setWError({});
    setWCodeInfo('');
    try {
      const reponse = await argent.codeRetrait();
      setWCodeSent(true);
      setWCode('');
      setWCodeInfo(reponse?.detail || `Code envoyé par SMS au ${currentUser.phone}.`);
    } catch (error) {
      setWError({ code: errorText(error) });
    } finally {
      setWCodeSending(false);
    }
  };

  const submitWithdrawal = async () => {
    const amount = Number(wAmount);
    const errors: Record<string, string> = {};
    if (!amount) errors.amount = 'Indiquez un montant.';
    else if (amount < minWithdrawal) errors.amount = `Minimum ${fcfa(minWithdrawal)}.`;
    else if (amount > balance) errors.amount = `Vous avez ${fcfa(balance)} disponibles.`;
    if (!telephoneValide(wPhone)) errors.phone = 'Numéro ivoirien à 10 chiffres.';
    else if (otherNumber && !wCodeSent) errors.code = 'Recevez d’abord un code sur le téléphone de votre compte.';
    else if (otherNumber && !/^\d{6}$/.test(wCode)) errors.code = 'Saisissez les 6 chiffres du code reçu par SMS.';
    if (Object.keys(errors).length) return setWError(errors);

    setWSending(true);
    try {
      await argent.retirer(amount, wMethod, telephoneApi(wPhone), otherNumber ? wCode : undefined);
      await onRefresh();
      setWAmount('');
      setWError({});
      setWCode('');
      setWCodeSent(false);
      setWCodeInfo('');
      setWCodeRequired(false);
      setWDone({ id: '', amount, method: wMethod, phone: telephoneApi(wPhone), createdAt: new Date().toISOString(), status: 'demande' });
    } catch (error) {
      const api = error instanceof ApiError ? error : null;
      const code = api?.champ('code');
      const phone = api?.champ('telephone');
      // Numéro différent sans code valide : message sous le code (le bouton « Renvoyer » reste proposé)
      if (code) {
        setWCodeRequired(true);
        setWError({ code });
      }
      else if (phone) setWError({ phone });
      else setWError({ amount: errorText(error) });
    } finally {
      setWSending(false);
    }
  };

  const sendIdDocument = async () => {
    if (!idRecto || !idVerso) {
      setIdError('Ajoutez le recto et le verso.');
      return;
    }
    setIdSending(true);
    setIdError('');
    try {
      const profil = await compte.completerProfil({ recto: idRecto, verso: idVerso });
      onUserUpdated({
        ...currentUser,
        hasIdDocument: Boolean(profil.piece_identite_recto && profil.piece_identite_verso),
        idVerified: profil.identite_verifiee,
      });
      setIdRecto(null);
      setIdVerso(null);
    } catch (error) {
      setIdError(errorText(error));
    } finally {
      setIdSending(false);
    }
  };

  const submitReview = async (dossier: Demande, rating: number, text: string) => {
    await temoignages.publier(dossier.id, rating, text);
    setReviewFor(null);
    setSpaceNotice('Merci pour votre avis. Il est publié sur la page d’accueil de KLATA.');
    await onRefresh();
  };

  /** Lance une action après confirmation et affiche son résultat. */
  const runAction = async (id: string, question: string | null, action: () => Promise<unknown>, done: string) => {
    if (question && !window.confirm(question)) return;
    setPendingId(id);
    setActionError('');
    try {
      await action();
      await onRefresh();
      setSpaceNotice(done);
    } catch (error) {
      setActionError(errorText(error));
    } finally {
      setPendingId(null);
    }
  };

  const withdrawRequest = (d: Demande) =>
    runAction(
      d.id,
      'Retirer votre demande pour cette pièce ? Elle redeviendra disponible.',
      () => dossiers.annuler(d.id),
      'Demande retirée.'
    );

  const undoPack = (lotId: string) =>
    runAction(
      `lot-${lotId}`,
      'Défaire le pack ? Chaque pièce reviendra à son tarif normal.',
      () => dossiers.dissoudrePack(lotId),
      'Pack défait : chaque pièce se paie maintenant séparément.'
    );

  const deleteDeclaration = (kind: 'loss' | 'found', id: string) =>
    runAction(
      `${kind}-${id}`,
      'Supprimer cette déclaration ? Elle ne sera plus recherchée.',
      () => (kind === 'loss' ? documents.supprimerPerte(id) : documents.supprimerDecouverte(id)),
      'Déclaration supprimée.'
    );

  const activateFound = (id: string) => {
    setFeeError('');
    setFeeFor(id);
  };

  const confirmFee = async (method: PaymentMethod) => {
    if (!feeFor) return;
    setFeeBusy(true);
    setFeeError('');
    try {
      await frais.payer([feeFor], method);
      await onRefresh();
      setFeeFor(null);
      setSpaceNotice('Annonce activée : le propriétaire peut maintenant la trouver.');
    } catch (error) {
      setFeeError(errorText(error));
    } finally {
      setFeeBusy(false);
    }
  };

  const saveEdit = async () => {
    if (!editing) return;
    if (!editing.date || !editing.place.trim()) {
      setEditError('Indiquez la date et le lieu.');
      return;
    }
    setEditSaving(true);
    setEditError('');
    try {
      if (editing.kind === 'loss') {
        await documents.modifierPerte(editing.id, {
          date_perte: editing.date,
          lieu_perte: editing.place.trim(),
          description_perte: editing.description.trim(),
        });
      } else {
        await documents.modifierDecouverte(editing.id, {
          date_decouverte: editing.date,
          lieu_decouverte: editing.place.trim(),
          description: editing.description.trim(),
        });
      }
      await onRefresh();
      setEditing(null);
      setSpaceNotice('Déclaration modifiée.');
    } catch (error) {
      setEditError(errorText(error));
    } finally {
      setEditSaving(false);
    }
  };

  /** Ouvre la fenêtre de paiement du pack (choix de l'opérateur). */
  const payPack = (offer: { dossiers: number[] } | null, lotId?: string, amount?: number) => {
    setPackError('');
    setPackToPay({ offer, lotId, amount });
  };

  /** Crée le pack (si besoin) puis le paie en une fois. */
  const confirmPack = async (method: PaymentMethod) => {
    if (!packToPay) return;
    setPackBusy(true);
    setPackError('');
    try {
      const id = packToPay.lotId ?? String((await dossiers.creerPack(packToPay.offer!.dossiers.map(String))).id);
      // Pack créé : un nouvel essai le paie sans en créer un autre
      setPackToPay({ ...packToPay, lotId: id });
      await dossiers.payerPack(id, method);
      await onRefresh();
      setPackToPay(null);
      setSpaceNotice('Pack payé. Les pièces vont être déposées au commissariat ; vous recevrez le rendez-vous.');
    } catch (error) {
      setPackError(errorText(error));
      await onRefresh().catch(() => undefined);
    } finally {
      setPackBusy(false);
    }
  };

  const skipReview = (dossier: Demande) => {
    const owner = positionIn(dossier, currentUser) === 'PROPRIETAIRE';
    setDemandes(prev =>
      prev.map(d => (d.id === dossier.id ? { ...d, ...(owner ? { isReviewedByLoser: true } : { isReviewedByInventeur: true }) } : d))
    );
    setReviewFor(null);
  };

  // ---------------------------------------------------------------- une carte de dossier

  const DossierCard = ({ dossier }: { dossier: Demande }) => {
    const position = positionIn(dossier, currentUser);
    const owner = position === 'PROPRIETAIRE';
    const step = stepOf(dossier);
    const { total, share } = rewardFor(dossier);
    const counterpart = owner ? dossier.inventeurName : dossier.ownerName;

    return (
      <div className="p-5 bg-white rounded-3xl ombre-carte space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-lg font-semibold text-slate-900 leading-snug">{dossier.docName}</p>
            {counterpart && <p className="text-sm text-slate-600 truncate">{counterpart}</p>}
          </div>
          <div className="text-right shrink-0 space-y-1">
            {position && <PositionTag position={position} />}
            <p className={`font-chiffre tabular-nums text-base font-semibold ${owner ? 'text-slate-900' : 'text-emerald-800'}`}>
              {owner ? fcfa(total) : fcfa(share)}
            </p>
          </div>
        </div>

        <StepTrack step={step} />

        {/* Ce qui m'attend, selon ma place dans ce dossier */}
        {step === 1 && owner && (
          <>
            {dossier.accessRefused ? (
              <p className="flex items-start gap-3 p-4 bg-rose-50 text-rose-900 rounded-2xl">
                <X className="w-5 h-5 mt-0.5 shrink-0" aria-hidden="true" />
                Désolé, la personne indique que ce n'est pas votre pièce.
              </p>
            ) : dossier.accessGranted ? (
              <Button variant="success" size="lg" className="w-full" onClick={() => setActiveSection('space-matches')}>
                Voir la pièce et payer
                <ArrowRight className="w-5 h-5" aria-hidden="true" />
              </Button>
            ) : (
              <p className="flex items-start gap-3 p-4 bg-slate-50 rounded-2xl text-slate-700">
                <Hourglass className="w-5 h-5 mt-0.5 text-slate-500 shrink-0" aria-hidden="true" />
                La personne qui détient la pièce doit vous ouvrir l'accès.
              </p>
            )}
          </>
        )}

        {step === 1 && !owner && (
          dossier.status === 'pending' ? (
            <Button size="lg" className="w-full" onClick={() => setActiveSection('space-requests')}>
              <HandHeart className="w-5 h-5" aria-hidden="true" />
              Répondre à la demande
            </Button>
          ) : (
            <p className="flex items-start gap-3 p-4 bg-slate-50 rounded-2xl text-slate-700">
              <Hourglass className="w-5 h-5 mt-0.5 text-slate-500 shrink-0" aria-hidden="true" />
              Vous avez ouvert l'accès. Le propriétaire doit maintenant payer la récompense.
            </p>
          )
        )}

        {step === 2 && !owner && (
          <>
            {dossier.depositDeadlineDay && (
              <p className="flex items-center gap-2 text-sm text-slate-600">
                <Hourglass className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                À déposer avant {dossier.depositDeadlineDay}
              </p>
            )}

            {dossier.plannedDepositDate ? (
              <div className="p-4 bg-emerald-50 rounded-2xl">
                <p className="text-sm text-emerald-800">Vous avez annoncé</p>
                <p className="mt-0.5 text-lg font-semibold text-slate-900">
                  {appointmentLabel(dossier.plannedDepositDay, dossier.plannedDepositDetail, dossier.plannedDepositTime)}
                </p>
                <p className="text-sm text-slate-600">{dossier.plannedDepositStation}</p>
                <button
                  type="button"
                  onClick={() => openPlan(dossier)}
                  className="mt-2 min-h-11 text-sm font-medium text-indigo-700 underline underline-offset-2 cursor-pointer"
                >
                  Changer le rendez-vous
                </button>
              </div>
            ) : (
              <Button size="lg" className="w-full" onClick={() => openPlan(dossier)}>
                <CalendarClock className="w-5 h-5" aria-hidden="true" />
                Quand irez-vous déposer ?
              </Button>
            )}

            {dossier.inventeurCode && (
              <div className="p-4 bg-slate-50 rounded-2xl flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm text-slate-500">Code à donner à l'agent</p>
                  <p className="font-mono text-2xl font-semibold text-slate-900 select-all">{dossier.inventeurCode}</p>
                  <p className="text-xs text-slate-500">L'agent peut aussi scanner le QR code.</p>
                </div>
                <QRCodeSVG value={dossier.inventeurCode} size={88} marginSize={1} title="QR code du code de dépôt" className="shrink-0 bg-white rounded-lg" />
              </div>
            )}
          </>
        )}

        {step === 2 && owner && (
          <div className="p-4 bg-slate-50 rounded-2xl space-y-2">
            {dossier.plannedDepositDate ? (
              <>
                <p className="text-sm text-slate-500">Dépôt annoncé</p>
                <p className="text-lg font-semibold text-slate-900">
                  {appointmentLabel(dossier.plannedDepositDay, dossier.plannedDepositDetail, dossier.plannedDepositTime)}
                </p>
                <p className="text-slate-700">{dossier.plannedDepositStation || dossier.commissariatName}</p>
              </>
            ) : (
              <p className="flex items-center gap-3 text-slate-700">
                <Hourglass className="w-5 h-5 text-slate-500 shrink-0" aria-hidden="true" />
                La personne doit encore annoncer quand elle déposera la pièce.
              </p>
            )}
            {dossier.depositDeadlineDay && <p className="text-sm text-slate-600">Au plus tard {dossier.depositDeadlineDay}.</p>}
          </div>
        )}

        {step === 3 && (
          <div className="p-4 bg-emerald-50 rounded-2xl space-y-1">
            <p className="text-slate-700">
              {owner ? 'Allez la chercher avec ce code :' : `Déposée à ${dossier.commissariatName}.`}
            </p>
            <p className="font-mono text-2xl font-semibold text-slate-900 select-all">
              {owner ? dossier.perdantCode || dossier.retrievalCode : dossier.inventeurCode || dossier.depositCode}
            </p>
            <p className="text-sm text-slate-600">{dossier.commissariatName}</p>
            {owner && (dossier.perdantCode || dossier.retrievalCode) && (
              <QRCodeSVG
                value={(dossier.perdantCode || dossier.retrievalCode)!}
                size={112}
                marginSize={1}
                title="QR code du code de retrait"
                className="mt-2 bg-white rounded-lg"
              />
            )}
          </div>
        )}

        {step === 4 && (
          <div className="flex flex-wrap items-center gap-3">
            <p className="flex items-center gap-2 text-emerald-800 font-medium">
              <Check className="w-5 h-5" aria-hidden="true" />
              {owner ? 'Pièce récupérée' : 'Récompense versée'}
            </p>
            {!(owner ? dossier.isReviewedByLoser : dossier.isReviewedByInventeur) && (
              <button
                type="button"
                onClick={() => setReviewFor(dossier)}
                className="ml-auto inline-flex items-center gap-2 min-h-11 px-3 text-sm font-medium text-indigo-700 cursor-pointer"
              >
                <Star className="w-4 h-4" aria-hidden="true" />
                Donner mon avis
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  // ---------------------------------------------------------------- rendu

  return (
    <div className="bg-[#F6F7FB] min-h-[calc(100vh-4rem)] py-5 sm:py-8" id="my-space">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-6">
        {/* Retour, sur les sous-pages */}
        {!isHome && (
          <header>
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 min-h-11 -ml-1 pr-3 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Retour
            </button>
            <h1 className="mt-2 font-display text-2xl sm:text-3xl font-semibold text-slate-900 tracking-tight">
              {view === 'requests'
                ? 'Quelqu’un réclame une pièce'
                : view === 'matches'
                  ? 'Mes pièces retrouvées'
                  : view === 'payments'
                    ? 'Mes paiements'
                    : view === 'withdraw'
                      ? 'Retirer mon argent'
                      : view === 'pay'
                        ? 'Payer la récompense'
                        : view === 'notifications'
                          ? 'Notifications'
                          : view === 'lost'
                            ? 'Mes documents perdus'
                            : view === 'found'
                              ? 'Mes documents trouvés'
                              : view === 'account'
                                ? 'Mon compte'
                                : view === 'settings'
                                  ? 'Paramètres'
                                  : 'Mon argent'}
            </h1>
          </header>
        )}

        {/* Rattachement des déclarations au compte */}
        {spaceNotice && (
          <p className="flex items-start gap-3 p-4 bg-emerald-50 text-emerald-900 rounded-2xl" role="status">
            <Check className="w-5 h-5 mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" />
            <span className="flex-1">{spaceNotice}</span>
            <button type="button" onClick={() => setSpaceNotice('')} className="p-1 -m-1 cursor-pointer" aria-label="Fermer">
              <X className="w-4 h-4" />
            </button>
          </p>
        )}

        {actionError && view !== 'requests' && (
          <p className="flex items-start gap-3 p-4 bg-rose-50 text-rose-900 rounded-2xl" role="alert">
            <X className="w-5 h-5 mt-0.5 shrink-0" aria-hidden="true" />
            <span className="flex-1">{actionError}</span>
          </p>
        )}

        {/* Pièces qui correspondent à mes déclarations */}
        {isHome && pendingMatches.length > 0 && (
          <button
            type="button"
            onClick={() => setActiveSection('space-matches')}
            className="w-full flex items-center gap-3 p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-left cursor-pointer"
          >
            <Sparkles className="w-5 h-5 shrink-0 text-emerald-700" aria-hidden="true" />
            <span className="flex-1 text-emerald-900 font-medium">
              {pendingMatches.length > 1
                ? `${pendingMatches.length} pièces trouvées correspondent à vos déclarations`
                : 'Une pièce trouvée correspond à votre déclaration'}
            </span>
            <ArrowRight className="w-5 h-5 shrink-0 text-emerald-700" aria-hidden="true" />
          </button>
        )}

        {isHome && notice && (
          <p className="flex items-start gap-3 p-4 bg-indigo-50 text-indigo-900 rounded-2xl">
            <Sparkles className="w-5 h-5 mt-0.5 shrink-0 text-indigo-600" aria-hidden="true" />
            <span className="flex-1">{notice}</span>
            <button type="button" onClick={onDismissNotice} className="p-1 -m-1 cursor-pointer" aria-label="Fermer">
              <X className="w-4 h-4" />
            </button>
          </p>
        )}

        {/* Identité à (re)vérifier avant le prochain retrait */}
        {isHome && currentUser.hasIdDocument && !currentUser.idVerified && (
          <p className="flex items-start gap-3 p-4 bg-amber-50 text-amber-900 rounded-2xl text-sm" role="status" id="space-identity-check">
            <ShieldCheck className="w-5 h-5 mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
            <span className="flex-1">
              {withdrawals.some(w => w.status === 'paye')
                ? 'Votre identité sera revérifiée avant votre prochain retrait. Vos récompenses restent sur votre solde en attendant.'
                : 'Votre pièce d’identité est en cours de vérification. Elle sera validée avant votre premier retrait.'}
            </span>
          </p>
        )}

        {/* Bandeau : salutation et solde */}
        {isHome && (
          <section
            id="space-money"
            className="relative overflow-hidden -mx-4 sm:mx-0 px-5 sm:px-7 pt-6 pb-7 md:pb-20 text-white sm:rounded-[28px] bg-[radial-gradient(130%_120%_at_100%_0%,#1D3A8A_0%,#0A2463_48%,#061538_100%)]"
          >
            <LogoWatermark className="-right-10 -top-8" size="w-56 h-56" opacity={0.07} />

            <div className="relative flex items-center gap-3">
              <span className="w-11 h-11 rounded-full bg-white/10 ring-1 ring-white/20 flex items-center justify-center text-sm font-semibold tracking-wide shrink-0">
                {salutation.initiales ?? <UserRound className="w-5 h-5" aria-hidden="true" />}
              </span>
              <div className="min-w-0">
                <p className="text-xs text-indigo-100/70">Bonjour</p>
                <p className="font-semibold truncate">{salutation.nom}</p>
              </div>
              {currentUser.idVerified && (
                <span className="ml-auto inline-flex items-center gap-1.5 shrink-0 rounded-full bg-emerald-400/15 px-2.5 py-1 text-xs font-medium text-emerald-200 ring-1 ring-emerald-300/30">
                  <BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  Identité vérifiée
                </span>
              )}
            </div>

            <p className="relative mt-8 text-xs font-semibold uppercase tracking-[0.16em] text-indigo-100/80">Solde disponible</p>
            <p className="relative mt-1.5 font-display text-5xl sm:text-6xl font-semibold leading-none tracking-tight">
              <MontantTitre valeur={balance} />
            </p>

            {(toReceive > 0 || toPay > 0) && (
              <div className="relative mt-5 flex flex-wrap gap-2">
                {toReceive > 0 && (
                  <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-sm ring-1 ring-white/15">
                    <ArrowDownLeft className="w-4 h-4 text-emerald-300" aria-hidden="true" />
                    À recevoir
                    <strong className="font-chiffre tabular-nums font-semibold">{fcfa(toReceive)}</strong>
                  </span>
                )}
                {toPay > 0 && (
                  <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-sm ring-1 ring-white/15">
                    <ArrowUpRight className="w-4 h-4 text-accent-300" aria-hidden="true" />
                    À payer
                    <strong className="font-chiffre tabular-nums font-semibold text-accent-200">{fcfa(toPay)}</strong>
                  </span>
                )}
              </div>
            )}
          </section>
        )}

        {/* Raccourcis */}
        {isHome && (
          <nav
            aria-label="Raccourcis"
            className="relative -mt-14 hidden md:grid grid-cols-4 gap-1 p-3 sm:p-4 bg-white rounded-[28px] shadow-[0_18px_40px_-20px_rgba(10,36,99,0.35)]"
          >
            {[
              {
                icon: FileQuestionMark,
                label: 'Perdu',
                tone: 'from-[#F2894F] to-[#D2541A] shadow-[0_10px_20px_-8px_rgba(224,92,26,0.55)]',
                badge: 0,
                onClick: () => setActiveSection('space-lost'),
              },
              {
                icon: HandHelping,
                label: 'Trouvé',
                tone: 'from-[#22C38E] to-[#047857] shadow-[0_10px_20px_-8px_rgba(4,120,87,0.5)]',
                badge: 0,
                onClick: () => setActiveSection('space-found'),
              },
              {
                icon: MessagesSquare,
                label: 'Demandes',
                tone: 'from-[#F7C04A] to-[#D98A06] shadow-[0_10px_20px_-8px_rgba(217,138,6,0.5)]',
                badge: accessRequests.length,
                onClick: () => setActiveSection('space-requests'),
              },
              {
                icon: WalletMinimal,
                label: 'Argent',
                tone: 'from-[#2D55B8] to-[#0A2463] shadow-[0_10px_20px_-8px_rgba(10,36,99,0.55)]',
                onClick: () => setActiveSection('space-wallet'),
              },
            ].map(({ icon: Icon, label, tone, badge, onClick }) => (
              <button
                key={label}
                type="button"
                onClick={onClick}
                className="group flex flex-col items-center gap-2 py-2 rounded-2xl cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
              >
                <span
                  className={`relative w-14 h-14 rounded-[18px] bg-gradient-to-br text-white flex items-center justify-center transition-transform group-hover:-translate-y-0.5 group-active:scale-95 ${tone}`}
                >
                  {/* Reflet discret en haut de la tuile */}
                  <span className="absolute inset-0 rounded-[18px] bg-gradient-to-b from-white/25 via-white/5 to-transparent ring-1 ring-inset ring-white/20" aria-hidden="true" />
                  <Icon className="relative w-6 h-6 drop-shadow-sm" strokeWidth={2} aria-hidden="true" />
                  {!!badge && badge > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-rose-600 text-white text-[11px] font-semibold ring-2 ring-white flex items-center justify-center">
                      {badge}
                    </span>
                  )}
                </span>
                <span className="text-xs font-semibold text-slate-700">{label}</span>
              </button>
            ))}
          </nav>
        )}


        {/* Mes dossiers, des deux côtés */}
        {isHome && mine.length > 0 && (
          <section className="space-y-3" id="space-dossiers">
            <SectionTitle count={mine.length}>Mes dossiers</SectionTitle>
            {mine.map(d => (
              <DossierCard key={d.id} dossier={d} />
            ))}
          </section>
        )}

        {isHome && mine.length === 0 && (
          <section className="p-6 sm:p-8 carte text-center">
            <span className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-50 to-indigo-100 ring-1 ring-indigo-200/70 text-indigo-700 flex items-center justify-center">
              {myLosses.length > 0 || myFound.length > 0 ? (
                <BellRing className="w-6 h-6" strokeWidth={1.8} aria-hidden="true" />
              ) : (
                <Sparkles className="w-6 h-6" strokeWidth={1.8} aria-hidden="true" />
              )}
            </span>
            <h2 className="mt-4 text-lg font-semibold text-slate-900 tracking-tight">
              {myLosses.length > 0 || myFound.length > 0 ? 'Vous serez prévenu' : 'Par quoi commençons-nous ?'}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed max-w-sm mx-auto">
              {myLosses.length > 0 || myFound.length > 0
                ? 'Vos déclarations sont enregistrées. Nous vous écrivons dès qu’une correspondance apparaît.'
                : 'Déclarez un document perdu ou trouvé, en deux minutes.'}
            </p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setActiveSection('declare-lost')}
                className="flex flex-col items-center gap-2 p-4 rounded-2xl bg-indigo-900 text-white hover:bg-indigo-800 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
              >
                <FileSearch className="w-6 h-6" strokeWidth={1.8} aria-hidden="true" />
                <span className="text-sm font-semibold leading-snug">J'ai perdu un document</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('declare-found')}
                className="flex flex-col items-center gap-2 p-4 rounded-2xl bg-white text-slate-900 ring-1 ring-slate-200 hover:bg-slate-50 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
              >
                <Camera className="w-6 h-6 text-emerald-700" strokeWidth={1.8} aria-hidden="true" />
                <span className="text-sm font-semibold leading-snug">J'ai trouvé un document</span>
              </button>
            </div>
          </section>
        )}

        {/* Demandes reçues : quelqu'un réclame un document que j'ai trouvé */}
        {isHome && (
          <section className="space-y-3" id="space-home-requests">
            <SectionTitle count={accessRequests.length || undefined}>Demandes</SectionTitle>
            {accessRequests.length > 0 ? (
              <ul className="carte divide-y divide-slate-100 overflow-hidden">
                {accessRequests.map(d => (
                  <li key={d.id}>
                    <button
                      type="button"
                      onClick={() => setActiveSection('space-requests')}
                      className="w-full flex items-center gap-3.5 px-4 sm:px-5 py-4 text-left hover:bg-slate-50/70 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-500"
                    >
                      <span className="w-12 h-12 rounded-full bg-gradient-to-br from-[#FDE7B0] to-[#F7C04A] text-amber-950 flex items-center justify-center text-base font-semibold shrink-0">
                        {initials(d.ownerName)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-slate-900 truncate">{d.ownerName}</span>
                        <span className="block text-sm text-slate-500 truncate">Réclame votre {d.docName}</span>
                      </span>
                      <StatusChip tone="amber" pulse>
                        À répondre
                      </StatusChip>
                      <ChevronRight className="w-5 h-5 shrink-0 text-slate-300" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex items-center gap-3.5 p-4 sm:p-5 carte">
                <span className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center shrink-0">
                  <MessagesSquare className="w-5 h-5" aria-hidden="true" />
                </span>
                <p className="text-sm leading-relaxed text-slate-500">
                  Aucune demande pour le moment. Quand quelqu’un réclamera un document que vous avez trouvé, elle apparaîtra ici.
                </p>
              </div>
            )}
          </section>
        )}

        {/* Mes déclarations de perte */}
        {view === 'lost' && myLosses.length > 0 && (
          <section className="space-y-3" id="space-losses">
            <ul className="space-y-3">
              {myLosses.map(l => {
                const editable = l.status === 'En recherche';
                const busy = pendingId === `loss-${l.id}`;
                const Icone = docIcon(l.documentTypeId);
                const statut = statutPerte(l);
                const etape = l.status === 'En recherche' ? 0 : l.status === 'Clôturé' ? 2 : 1;
                return (
                  <li key={l.id} className="carte overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setVoirPerteId(l.id)}
                      aria-label={`Voir ma déclaration : ${SHORT_DOC_NAMES[l.documentTypeId] ?? l.documentTypeId} de ${l.ownerName}`}
                      className="w-full flex gap-4 p-4 sm:p-5 text-left hover:bg-slate-50/70 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-600"
                    >
                      <span className="w-[72px] h-[72px] rounded-2xl bg-gradient-to-br from-accent-50 to-orange-100/70 text-accent-700 flex items-center justify-center shrink-0">
                        <Icone className="w-7 h-7" strokeWidth={1.5} aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-700 truncate">
                            {SHORT_DOC_NAMES[l.documentTypeId] ?? l.documentTypeId}
                          </p>
                          <StatusChip tone={statut.tone} pulse={statut.pulse}>
                            {statut.label}
                          </StatusChip>
                        </div>
                        <p className="mt-1 font-display text-lg font-semibold leading-snug text-slate-900 truncate">{l.ownerName}</p>
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 min-w-0">
                          <CalendarDays className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span className="shrink-0">{dateFr(l.lostDate)}</span>
                          <MapPin className="w-3.5 h-3.5 shrink-0 ml-1" aria-hidden="true" />
                          <span className="truncate">{l.lostPlace}</span>
                        </p>
                      </div>
                      <ChevronRight className="w-5 h-5 self-center shrink-0 text-slate-300" aria-hidden="true" />
                    </button>

                    {/* Parcours du document */}
                    <ol className="grid grid-cols-3 gap-1.5 px-4 sm:px-5 pb-4" aria-label="Avancement">
                      {['Déclaré', 'Retrouvé', 'Récupéré'].map((nom, i) => (
                        <li key={nom} className="min-w-0" aria-current={i === etape ? 'step' : undefined}>
                          <span className={`block h-1 rounded-full ${i <= etape ? 'bg-accent-500' : 'bg-slate-200'}`} />
                          <span
                            className={`mt-1.5 block text-xs truncate ${
                              i === etape ? 'font-semibold text-slate-900' : i < etape ? 'text-slate-500' : 'text-slate-500/80'
                            }`}
                          >
                            {nom}
                          </span>
                        </li>
                      ))}
                    </ol>

                    {editable && (
                      <div className="flex items-center justify-end gap-2 px-4 sm:px-5 pb-4">
                        <IconAction
                          icon={Pencil}
                          label="Modifier"
                          onClick={() => {
                            setEditError('');
                            setEditing({ kind: 'loss', id: l.id, date: l.lostDate, place: l.lostPlace, description: l.description ?? '' });
                          }}
                        />
                        <IconAction
                          icon={Trash2}
                          label={busy ? 'Suppression…' : 'Supprimer'}
                          danger
                          disabled={busy}
                          onClick={() => deleteDeclaration('loss', l.id)}
                        />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* Mes annonces de pièces trouvées */}
        {view === 'found' && myFound.length > 0 && (
          <section className="space-y-3" id="space-found">
            <ul className="space-y-3">
              {myFound.map(f => {
                const busy = pendingId === `found-${f.id}`;
                const Icone = docIcon(f.documentTypeId);
                const statut = statutTrouvaille(f);
                const etape = !f.isFeePaid ? 0 : f.status === 'En attente' ? 1 : f.status === 'Matché' ? 2 : 3;
                const editable = f.status === 'En attente';
                return (
                  <li key={f.id} className="overflow-hidden carte">
                    <button
                      type="button"
                      onClick={() => setVoirTrouveId(f.id)}
                      aria-label={`Voir ma déclaration : ${SHORT_DOC_NAMES[f.documentTypeId] ?? f.documentTypeId} de ${f.ownerName}`}
                      className="w-full flex gap-4 p-4 sm:p-5 text-left hover:bg-slate-50/70 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-emerald-600"
                    >
                      {/* Vignette : la photo prise par l'inventeur, sinon l'icône du document */}
                      <span className="relative w-[72px] h-[72px] rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50 text-emerald-700 flex items-center justify-center shrink-0 overflow-hidden">
                        <Icone className="w-7 h-7" strokeWidth={1.5} aria-hidden="true" />
                        {f.photoUrl && (
                          <img
                            src={f.photoUrl}
                            alt=""
                            loading="lazy"
                            onError={e => (e.currentTarget.style.display = 'none')}
                            className="absolute inset-0 w-full h-full object-cover"
                          />
                        )}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700 truncate">
                            {SHORT_DOC_NAMES[f.documentTypeId] ?? f.documentTypeId}
                          </p>
                          <StatusChip tone={statut.tone} pulse={statut.pulse}>
                            {statut.label}
                          </StatusChip>
                        </div>
                        <p className="mt-1 font-display text-lg font-semibold leading-snug text-slate-900 truncate">{f.ownerName}</p>
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 min-w-0">
                          <CalendarDays className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span className="shrink-0">{dateFr(f.foundDate)}</span>
                          <MapPin className="w-3.5 h-3.5 shrink-0 ml-1" aria-hidden="true" />
                          <span className="truncate">{f.foundPlace}</span>
                        </p>
                      </div>
                      <ChevronRight className="w-5 h-5 self-center shrink-0 text-slate-300" aria-hidden="true" />
                    </button>

                    {/* Parcours de la pièce */}
                    <ol className="grid grid-cols-4 gap-1.5 px-4 sm:px-5 pb-4" aria-label="Avancement">
                      {['Déclarée', 'En ligne', 'Réclamée', 'Remise'].map((nom, i) => (
                        <li key={nom} className="min-w-0" aria-current={i === etape ? 'step' : undefined}>
                          <span className={`block h-1 rounded-full ${i <= etape ? 'bg-emerald-500' : 'bg-slate-200'}`} />
                          <span
                            className={`mt-1.5 block text-xs truncate ${
                              i === etape ? 'font-semibold text-slate-900' : i < etape ? 'text-slate-500' : 'text-slate-500/80'
                            }`}
                          >
                            {nom}
                          </span>
                        </li>
                      ))}
                    </ol>

                    {editable && (
                      <div className="flex items-center justify-end gap-2 px-4 sm:px-5 pb-4">
                        <IconAction
                          icon={Pencil}
                          label="Modifier"
                          onClick={() => {
                            setEditError('');
                            setEditing({
                              kind: 'found',
                              id: f.id,
                              date: f.foundDate,
                              place: f.foundPlace,
                              description: f.description ?? '',
                            });
                          }}
                        />
                        <IconAction
                          icon={Trash2}
                          label={busy ? 'Suppression…' : 'Supprimer'}
                          danger
                          disabled={busy}
                          onClick={() => deleteDeclaration('found', f.id)}
                        />
                      </div>
                    )}

                    {/* Activation : un bandeau doux en pied de carte */}
                    {!f.isFeePaid && f.status === 'En attente' && (
                      <div className="flex items-center gap-3 px-4 sm:px-5 py-3.5 bg-white border-t border-slate-100">
                        <EyeOff className="w-4 h-4 shrink-0 text-slate-900" aria-hidden="true" />
                        <p className="flex-1 min-w-0 text-xs leading-snug text-slate-900">
                          Invisible pour le propriétaire tant qu’elle n’est pas activée.
                        </p>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => activateFound(f.id)}
                          className="shrink-0 inline-flex items-center gap-1.5 h-10 px-4 rounded-full bg-gradient-to-b from-[#1D3A8A] to-[#0A2463] text-white text-sm font-semibold shadow-[0_8px_18px_-8px_rgba(10,36,99,0.6)] hover:brightness-110 active:scale-[0.98] transition cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700"
                        >
                          <Sparkles className="w-4 h-4" aria-hidden="true" />
                          {busy ? 'Paiement…' : 'Activer · 100 FCFA'}
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* Historiques vides */}
        {view === 'lost' && myLosses.length === 0 && (
          <section className="carte px-6 py-9 text-center">
            <IllustrationVide sujet="perdu" />
            <p className="mt-4 font-semibold text-slate-900">Aucun document perdu déclaré</p>
            <p className="mt-1 text-sm text-slate-500">Déclarez une perte : KLATA vérifie si le document a déjà été trouvé.</p>
            <button
              type="button"
              onClick={() => setActiveSection('declare-lost')}
              className="mt-5 inline-flex items-center justify-center min-h-11 px-5 rounded-full bg-indigo-900 text-white text-sm font-semibold hover:bg-indigo-800 transition-colors cursor-pointer"
            >
              Déclarer une perte
            </button>
          </section>
        )}
        {view === 'found' && myFound.length === 0 && (
          <section className="carte px-6 py-9 text-center">
            <IllustrationVide sujet="trouve" />
            <p className="mt-4 font-semibold text-slate-900">Aucun document trouvé déclaré</p>
            <p className="mt-1 text-sm text-slate-500">Vous avez trouvé un document ? Déclarez-le et recevez une récompense à la remise.</p>
            <button
              type="button"
              onClick={() => setActiveSection('declare-found')}
              className="mt-5 inline-flex items-center justify-center min-h-11 px-5 rounded-full bg-gradient-to-b from-[#0E9A6E] to-[#047857] text-white text-sm font-semibold hover:brightness-110 transition cursor-pointer"
            >
              Déclarer un document trouvé
            </button>
          </section>
        )}

        {/* ------------------------------------------------ Notifications */}
        {view === 'notifications' && <NotificationsList notifications={notifications} onReadAll={onReadNotifications} />}

        {/* ------------------------------------------------ Demandes d'accès reçues */}
        {view === 'requests' && (
          <section className="space-y-3">
            {accessRequests.map(d => {
              const piece = foundDeclarations.find(f => f.id === d.foundDecId);
              const sameName = piece ? piece.ownerName.trim().toLowerCase() === d.ownerName.trim().toLowerCase() : false;
              return (
                <div key={d.id} className="p-5 bg-white border-2 border-amber-200 rounded-3xl space-y-4">
                  <div className="flex items-center gap-4">
                    <span className="w-14 h-14 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center text-lg font-semibold shrink-0">
                      {initials(d.ownerName)}
                    </span>
                    <div className="min-w-0">
                      <p className="text-lg font-semibold text-slate-900 leading-snug">{d.ownerName}</p>
                      <p className="text-sm text-slate-600">demande à voir votre {d.docName}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-4 bg-slate-50 rounded-2xl">
                      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Votre pièce</p>
                      <div className="mt-2">
                        <PhotoCarousel
                          photos={photosOf(d)}
                          onZoom={index => setZoomPhoto({ dossierId: d.id, index })}
                          onRenouveler={renouvelerPhotos}
                        />
                      </div>
                      <p className="mt-2 text-base font-semibold text-slate-900">{piece?.ownerName ?? d.ownerName}</p>
                      <p className="text-sm text-slate-600">Trouvée : {piece?.foundPlace ?? '—'}</p>
                    </div>

                    <div className="p-4 bg-slate-50 rounded-2xl">
                      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Ce qu'elle déclare</p>
                      <dl className="mt-2 space-y-1.5 text-sm">
                        <div className="flex gap-2">
                          <dt className="text-slate-500 shrink-0">Nom</dt>
                          <dd className={`font-semibold ${sameName ? 'text-emerald-800' : 'text-slate-900'}`}>
                            {d.ownerName}
                            {sameName && <Check className="inline w-4 h-4 ml-1" aria-label="identique" />}
                          </dd>
                        </div>
                        {d.ownerBirthDate && (
                          <div className="flex gap-2">
                            <dt className="text-slate-500 shrink-0">Né(e) le</dt>
                            <dd className="text-slate-900">{d.ownerBirthDate}</dd>
                          </div>
                        )}
                        {d.ownerBirthPlace && (
                          <div className="flex gap-2">
                            <dt className="text-slate-500 shrink-0">À</dt>
                            <dd className="text-slate-900">{d.ownerBirthPlace}</dd>
                          </div>
                        )}
                        <div className="flex gap-2">
                          <dt className="text-slate-500 shrink-0">Perdue le</dt>
                          <dd className="text-slate-900">{d.lostDate}</dd>
                        </div>
                        <div className="flex gap-2">
                          <dt className="text-slate-500 shrink-0">Perdue à</dt>
                          <dd className="text-slate-900">{d.lostPlace}</dd>
                        </div>
                      </dl>
                    </div>
                  </div>

                  {d.lostDescription && (
                    <div className="p-4 bg-slate-50 rounded-2xl">
                      <p className="text-xs text-slate-500">Comment elle dit l'avoir perdue</p>
                      <p className="mt-1 text-slate-800 leading-relaxed">{d.lostDescription}</p>
                    </div>
                  )}

                  <p className="text-center text-lg font-semibold text-slate-900">Lui ouvrir l'accès à la photo ?</p>
                  <p className="text-center text-sm text-slate-500">
                    Répondez sous 48 heures : sans réponse, la demande est annulée.
                  </p>

                  {actionError && busyId === null && (
                    <p className="text-sm text-rose-700" role="alert">
                      {actionError}
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <Button variant="success" size="lg" disabled={busyId === d.id} onClick={() => answerAccess(d.id, true)} id={`grant-${d.id}`}>
                      <Check className="w-5 h-5" aria-hidden="true" />
                      Accorder
                    </Button>
                    <Button variant="secondary" size="lg" disabled={busyId === d.id} onClick={() => answerAccess(d.id, false)}>
                      <X className="w-5 h-5" aria-hidden="true" />
                      Refuser
                    </Button>
                  </div>
                </div>
              );
            })}

            {accessRequests.length === 0 && (
              <p className="p-8 text-center text-slate-600 bg-white border border-slate-200 rounded-3xl">
                Personne ne réclame vos pièces pour le moment.
              </p>
            )}
          </section>
        )}

        {/* ------------------------------------------------ Mes pièces retrouvées */}
        {view === 'matches' && (
          <section className="space-y-3">
            {pendingMatches.length > 0 && (
              <div className="p-5 bg-white border-2 border-emerald-200 rounded-3xl space-y-3">
                <p className="text-lg font-semibold text-slate-900">Elles correspondent à vos déclarations</p>
                <p className="text-sm text-slate-600">
                  Réclamez-la : la personne qui l'a trouvée compare vos informations avant de vous montrer la photo.
                </p>
                <ul className="space-y-2">
                  {pendingMatches.map(m => (
                    <li key={`${m.foundDecId}-${m.lossId}`} className="p-4 bg-emerald-50 rounded-2xl space-y-3">
                      <div>
                        <p className="font-semibold text-slate-900">{SHORT_DOC_NAMES[m.documentTypeId] ?? m.documentTypeId}</p>
                        <p className="text-sm text-slate-600">
                          Trouvée à {m.foundPlace}
                          {m.foundDate && ` · le ${m.foundDate}`}
                        </p>
                      </div>
                      <Button variant="success" className="w-full" onClick={() => onClaim(m.foundDecId, m.lossId)}>
                        C'est ma pièce, la réclamer
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {packOffers.map(offer => (
              <div key={offer.dossiers.join('-')} className="p-5 bg-indigo-900 text-white rounded-3xl space-y-3">
                <p className="text-lg font-semibold">Vos {offer.dossiers.length} pièces ensemble</p>
                <p className="text-sm text-indigo-100/80">
                  Elles ont été trouvées par la même personne. Si vous le souhaitez, payez-les en une fois :{' '}
                  <strong className="text-white">{fcfa(offer.montant_pack)}</strong> au lieu de{' '}
                  <span className="line-through">{fcfa(offer.montant_unitaire_total)}</span>
                  {offer.pourboires ? <>, pourboire de {fcfa(offer.pourboires)} compris</> : null}.
                </p>
                <Button variant="success" size="lg" className="w-full" disabled={packBusy} onClick={() => payPack(offer, undefined, offer.montant_pack)}>
                  <Coins className="w-5 h-5" aria-hidden="true" />
                  {packBusy ? 'Paiement…' : `Payer le pack · ${fcfa(offer.montant_pack)}`}
                </Button>
              </div>
            ))}

            {packError && (
              <p className="p-4 bg-rose-50 text-rose-800 text-sm rounded-2xl" role="alert">
                {packError}
              </p>
            )}

            {myMatches.map(d => {
              const piece = foundDeclarations.find(f => f.id === d.foundDecId);
              const { total } = rewardFor(d);

              if (d.accessRefused) {
                return (
                  <div key={d.id} className="p-5 bg-white border border-slate-200 rounded-3xl space-y-3">
                    <p className="text-lg font-semibold text-slate-900">{d.docName}</p>
                    <p className="flex items-start gap-3 p-4 bg-rose-50 text-rose-900 rounded-2xl">
                      <X className="w-5 h-5 mt-0.5 shrink-0" aria-hidden="true" />
                      Désolé, la personne qui détient cette pièce indique que ce n'est pas la vôtre.
                    </p>
                    <Button variant="secondary" className="w-full" onClick={() => setActiveSection('declare-lost')}>
                      Déclarer ma perte
                    </Button>
                  </div>
                );
              }

              if (!d.accessGranted) {
                return (
                  <div key={d.id} className="p-5 bg-white border border-slate-200 rounded-3xl space-y-3">
                    <p className="text-lg font-semibold text-slate-900">{d.docName}</p>
                    <p className="flex items-start gap-3 p-4 bg-slate-50 rounded-2xl text-slate-700">
                      <Hourglass className="w-5 h-5 mt-0.5 text-slate-500 shrink-0" aria-hidden="true" />
                      Votre demande est partie. La personne qui détient la pièce doit vous ouvrir l'accès. Vous recevrez
                      un message.
                    </p>
                    <button
                      type="button"
                      disabled={pendingId === d.id}
                      onClick={() => withdrawRequest(d)}
                      className="w-full min-h-11 text-sm font-medium text-slate-600 hover:text-rose-700 cursor-pointer disabled:opacity-50"
                    >
                      Retirer ma demande
                    </button>
                  </div>
                );
              }

              return (
                <div key={d.id} className="p-5 bg-white border-2 border-emerald-200 rounded-3xl space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-lg font-semibold text-slate-900">{d.docName}</p>
                    <span className="shrink-0 text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800">
                      Accès accordé
                    </span>
                  </div>

                  {/* Les pièces du dossier, recto et verso, numéro masqué avant paiement */}
                  <PhotoCarousel photos={photosOf(d)} masked onRenouveler={renouvelerPhotos} />

                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                    <div>
                      <dt className="text-slate-500">Nom sur la pièce</dt>
                      <dd className="text-base font-semibold text-slate-900">{d.ownerName}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Numéro</dt>
                      <dd className="font-mono text-base text-slate-900">{maskValue(d.docNumber)}</dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-slate-500">Trouvée</dt>
                      <dd className="text-slate-900">{piece?.foundPlace ?? d.lostPlace}</dd>
                    </div>
                  </dl>

                  <p className="text-center text-lg font-semibold text-slate-900">Est-ce bien votre pièce ?</p>

                  {d.lotId ? (
                    <>
                      <Button variant="success" size="lg" className="w-full" disabled={packBusy} onClick={() => payPack(null, d.lotId)}>
                        <Coins className="w-5 h-5" aria-hidden="true" />
                        Payer le pack
                      </Button>
                      <button
                        type="button"
                        disabled={pendingId === `lot-${d.lotId}`}
                        onClick={() => undoPack(d.lotId!)}
                        className="w-full min-h-11 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer disabled:opacity-50"
                      >
                        Défaire le pack
                      </button>
                    </>
                  ) : (
                    <>
                      <Button variant="success" size="lg" className="w-full" onClick={() => onStartPayment?.(d.id)}>
                        <Coins className="w-5 h-5" aria-hidden="true" />
                        Oui, payer {fcfa(total)}
                      </Button>
                      <button
                        type="button"
                        disabled={pendingId === d.id}
                        onClick={() => withdrawRequest(d)}
                        className="w-full min-h-11 text-sm font-medium text-slate-600 hover:text-rose-700 cursor-pointer disabled:opacity-50"
                      >
                        Ce n'est pas ma pièce, retirer ma demande
                      </button>
                    </>
                  )}
                  <p className="text-center text-sm text-slate-500">
                    L'argent reste bloqué chez KLATA jusqu'à la remise au commissariat.
                  </p>
                </div>
              );
            })}

            {myMatches.length === 0 && pendingMatches.length === 0 && (
              <p className="p-8 text-center text-slate-600 bg-white border border-slate-200 rounded-3xl">
                Aucune pièce retrouvée pour le moment. Nous cherchons toujours.
              </p>
            )}
          </section>
        )}

        {/* ------------------------------------------------ Argent */}
        {view === 'wallet' && (
          <>
            {/* Carte du solde */}
            <section className="relative overflow-hidden px-5 sm:px-7 pt-6 pb-6 text-white rounded-[28px] bg-[radial-gradient(130%_120%_at_100%_0%,#1D3A8A_0%,#0A2463_48%,#061538_100%)] shadow-[0_24px_48px_-24px_rgba(10,36,99,0.6)]">
              <LogoWatermark className="-right-12 -top-10" size="w-60 h-60" opacity={0.07} />

              <p className="relative text-xs font-semibold uppercase tracking-[0.16em] text-indigo-100/80">Solde disponible</p>
              <p className="relative mt-2 font-display text-5xl sm:text-6xl font-semibold leading-none tracking-tight"><MontantTitre valeur={balance} /></p>

              <dl className="relative mt-6 grid grid-cols-3 gap-2">
                {[
                  { label: 'Reçu', valeur: received, icone: ArrowDownLeft, teinte: 'text-emerald-300' },
                  { label: 'À recevoir', valeur: toReceive, icone: Hourglass, teinte: 'text-amber-300' },
                  { label: 'Payé', valeur: paidOut, icone: ArrowUpRight, teinte: 'text-accent-300' },
                ].map(({ label, valeur, icone: Icone, teinte }) => (
                  <div key={label} className="rounded-2xl bg-white/[0.08] px-3 py-3">
                    <dt className="flex items-center gap-1.5 text-[11px] text-indigo-100/70">
                      <Icone className={`w-3.5 h-3.5 shrink-0 ${teinte}`} aria-hidden="true" />
                      {label}
                    </dt>
                    <dd className="mt-1 font-chiffre tabular-nums text-sm font-semibold truncate">{fcfa(valeur)}</dd>
                  </div>
                ))}
              </dl>

              <button
                type="button"
                disabled={balance < minWithdrawal}
                onClick={() => setActiveSection('space-withdraw')}
                className="relative mt-6 w-full inline-flex items-center justify-center gap-2 h-12 rounded-full bg-white text-indigo-950 text-sm font-semibold shadow-[0_10px_24px_-12px_rgba(0,0,0,0.5)] hover:bg-indigo-50 active:scale-[0.99] transition cursor-pointer disabled:bg-white/15 disabled:text-white/60 disabled:shadow-none disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <WalletMinimal className="w-[18px] h-[18px]" aria-hidden="true" />
                Retirer mon argent
              </button>
              {balance < minWithdrawal && (
                <p className="relative mt-2.5 text-center text-xs text-indigo-100/60">
                  Retrait possible à partir de {fcfa(minWithdrawal)}.
                </p>
              )}
            </section>

            {wallet && wallet.upcoming > 0 && (
              <p className="flex items-start gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <Hourglass className="w-4 h-4 mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
                <span>
                  <strong className="font-semibold">{fcfa(wallet.upcoming)}</strong> arriveront dès la remise des pièces au
                  commissariat.
                </span>
              </p>
            )}

            {/* Mouvements */}
            <section className="space-y-3">
              <SectionTitle>Mes mouvements</SectionTitle>
              <ul className="carte divide-y divide-slate-100 overflow-hidden">
                {asFinder
                  .filter(d => d.isReleased)
                  .map(d => (
                    <li key={`in-${d.id}`} className="flex items-center gap-3.5 px-4 sm:px-5 py-4">
                      <span className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                        <ArrowDownLeft className="w-5 h-5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium text-slate-900 truncate">Récompense reçue</span>
                        <span className="block text-xs text-slate-500 truncate">
                          {d.docName} · {d.releasedAt}
                        </span>
                      </span>
                      <span className="font-chiffre tabular-nums text-[15px] font-semibold text-emerald-600 shrink-0">+{fcfa(rewardFor(d).share)}</span>
                    </li>
                  ))}

                {asOwner
                  .filter(d => d.isPaid)
                  .map(d => (
                    <li key={`out-${d.id}`} className="flex items-center gap-3.5 px-4 sm:px-5 py-4">
                      <span className="w-11 h-11 rounded-2xl bg-accent-50 text-accent-600 flex items-center justify-center shrink-0">
                        <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium text-slate-900 truncate">Récompense payée</span>
                        <span className="block text-xs text-slate-500 truncate">
                          {d.docName} · {d.date}
                        </span>
                      </span>
                      <span className="font-chiffre tabular-nums text-[15px] font-semibold text-slate-800 shrink-0">−{fcfa(rewardFor(d).total)}</span>
                    </li>
                  ))}

                {withdrawals.map(w => (
                  <li key={w.id} className="flex items-center gap-3.5 px-4 sm:px-5 py-4">
                    <span className="w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                      <WalletMinimal className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-slate-900 truncate">Retrait {methodName(w.method)}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        {new Date(w.createdAt).toLocaleDateString('fr-FR')}
                        {w.status === 'paye' ? (
                          <StatusChip tone="emerald">Envoyé</StatusChip>
                        ) : w.status === 'rejete' ? (
                          <StatusChip tone="slate">Rejeté, montant rendu</StatusChip>
                        ) : (
                          <StatusChip tone="amber" pulse>
                            En cours
                          </StatusChip>
                        )}
                      </span>
                      {w.status === 'rejete' && w.rejectReason && (
                        <span className="mt-1 block text-xs text-rose-600">{w.rejectReason}</span>
                      )}
                    </span>
                    <span
                      className={`font-chiffre tabular-nums text-[15px] font-semibold shrink-0 ${w.status === 'rejete' ? 'text-slate-400 line-through' : 'text-slate-800'}`}
                    >
                      −{fcfa(w.amount)}
                    </span>
                  </li>
                ))}

                {received === 0 && paidOut === 0 && withdrawals.length === 0 && (
                  <li className="px-6 py-9 text-center">
                    <IllustrationVide sujet="argent" />
                    <p className="mt-4 text-sm font-semibold text-slate-800">Aucun mouvement pour le moment.</p>
                    <p className="mt-1 text-xs text-slate-400">Vos récompenses et vos retraits apparaîtront ici.</p>
                  </li>
                )}
              </ul>
            </section>
          </>
        )}

        {/* ------------------------------------------------ Retrait */}
        {view === 'withdraw' &&
          (wDone ? (
            <section className="px-6 py-8 carte text-center">
              <span className="mx-auto w-16 h-16 rounded-full bg-gradient-to-b from-[#22C38E] to-[#047857] text-white flex items-center justify-center ring-8 ring-emerald-50 shadow-[0_10px_20px_-8px_rgba(4,120,87,0.5)]">
                <Check className="w-8 h-8" strokeWidth={2.2} aria-hidden="true" />
              </span>
              <p className="mt-6 text-xs font-semibold uppercase tracking-[0.16em] text-slate-600">Demande envoyée</p>
              <p className="mt-2 font-display text-4xl font-semibold tracking-tight text-slate-900"><MontantTitre valeur={wDone.amount} /></p>
              <p className="mt-3 text-sm text-slate-600">
                Sur {methodName(wDone.method)} · <span className="font-mono whitespace-nowrap">{wDone.phone}</span>
              </p>
              <p className="mt-1 text-xs text-slate-500">Traitée par l’équipe KLATA, en général dans la journée.</p>
              <Button
                size="lg"
                className="mt-7 w-full rounded-full"
                onClick={() => {
                  setWDone(null);
                  setActiveSection('space-wallet');
                }}
              >
                Terminer
              </Button>
            </section>
          ) : (
            !currentUser.hasIdDocument ? (
            <section className="p-5 sm:p-6 carte space-y-5" id="withdraw-id">
              <div className="flex items-start gap-3.5">
                <span className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-6 h-6" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold text-slate-900">Votre pièce d'identité</h2>
                  <p className="mt-0.5 text-sm leading-relaxed text-slate-600">
                    Avant le premier versement, KLATA vérifie votre identité. Elle reste privée et n'est jamais publiée.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <PhotoSlot id="withdraw-id-recto" label="Recto" preview={idRecto} onChange={url => { setIdRecto(url); setIdError(''); }} />
                <PhotoSlot id="withdraw-id-verso" label="Verso" preview={idVerso} onChange={url => { setIdVerso(url); setIdError(''); }} />
              </div>
              {idError && (
                <p className="text-sm text-rose-700" role="alert">
                  {idError}
                </p>
              )}
              <Button size="lg" className="w-full rounded-full" disabled={idSending} onClick={sendIdDocument}>
                {idSending ? 'Envoi…' : 'Envoyer ma pièce'}
              </Button>
            </section>
            ) : (
            <section className="space-y-4">
              {/* Solde disponible */}
              <div className="relative overflow-hidden rounded-[28px] px-5 sm:px-7 py-5 text-white bg-[radial-gradient(130%_120%_at_100%_0%,#1D3A8A_0%,#0A2463_48%,#061538_100%)] shadow-[0_24px_48px_-24px_rgba(10,36,99,0.6)]">
                <LogoWatermark className="-right-10 -top-10" size="w-44 h-44" opacity={0.07} />
                <p className="relative text-xs font-semibold uppercase tracking-[0.16em] text-indigo-100/80">Disponible</p>
                <p className="relative mt-1.5 font-display text-4xl font-semibold leading-none tracking-tight"><MontantTitre valeur={balance} /></p>
              </div>

              {!currentUser.idVerified && (
                <p className="flex items-start gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
                  <Hourglass className="w-4 h-4 mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
                  <span>
                  {withdrawals.some(w => w.status === 'paye')
                    ? 'Votre identité sera revérifiée avant ce retrait (votre nom ou votre pièce a changé). Vous pouvez faire la demande : elle sera versée dès la vérification terminée.'
                    : "Votre pièce d'identité est en cours de vérification. Vous pouvez faire la demande : elle sera versée dès la vérification terminée."}
                  </span>
                </p>
              )}

              <div className="p-5 sm:p-6 carte space-y-5">

              <Field id="withdraw-amount" label="Combien retirer ?" required error={wError.amount}>
                <input
                  id="withdraw-amount"
                  inputMode="numeric"
                  value={wAmount}
                  onChange={e => {
                    setWAmount(e.target.value.replace(/[^0-9]/g, ''));
                    setWError({});
                  }}
                  placeholder={String(balance)}
                  className={`${inputClass(!!wError.amount)} font-chiffre tabular-nums text-2xl h-16 text-center`}
                />
              </Field>

              <button
                type="button"
                onClick={() => {
                  setWAmount(String(balance));
                  setWError({});
                }}
                className="mx-auto flex items-center justify-center min-h-10 px-4 rounded-full bg-slate-100 text-sm font-semibold text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                Tout retirer · {fcfa(balance)}
              </button>

              <fieldset>
                <legend className="text-sm font-medium text-slate-800 mb-2">Envoyer sur</legend>
                <div className="grid grid-cols-3 gap-2">
                  {WITHDRAW_METHODS.map(m => (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={wMethod === m.id}
                      onClick={() => setWMethod(m.id)}
                      className={`relative flex flex-col items-center gap-2 p-3 min-h-24 rounded-2xl cursor-pointer transition ${
                        wMethod === m.id ? 'bg-emerald-50 ring-2 ring-emerald-600' : 'bg-slate-50 hover:bg-slate-100'
                      }`}
                    >
                      {wMethod === m.id && (
                        <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center" aria-hidden="true">
                          <Check className="w-3 h-3" strokeWidth={2.5} />
                        </span>
                      )}
                      <img src={m.logo} alt="" className="w-10 h-10 rounded-xl object-cover shadow-sm" />
                      <span className="text-xs font-medium text-slate-700 text-center leading-tight">{m.name}</span>
                    </button>
                  ))}
                </div>
              </fieldset>

              <Field id="withdraw-phone" label="Numéro à créditer" required error={wError.phone}>
                <input
                  id="withdraw-phone"
                  inputMode="tel"
                  autoComplete="tel"
                  value={wPhone}
                  onChange={e => {
                    setWPhone(e.target.value);
                    setWError({});
                    setWCodeSent(false);
                    setWCode('');
                    setWCodeInfo('');
                    setWCodeRequired(false);
                  }}
                  className={`${inputClass(!!wError.phone)} font-mono`}
                />
              </Field>

              {/* Autre numéro que celui du compte : confirmation par un code envoyé au téléphone du compte */}
              {otherNumber && (
                <div className="p-4 bg-amber-50 rounded-2xl space-y-3" id="withdraw-code-box">
                  <p className="text-sm text-amber-900">
                    Ce numéro n’est pas celui de votre compte. Pour vous protéger, confirmez avec le code envoyé par SMS au{' '}
                    <span className="font-mono whitespace-nowrap">{currentUser.phone}</span>.
                  </p>
                  {wCodeSent && (
                    <Field id="withdraw-code" label="Code reçu par SMS (6 chiffres)" required error={wError.code}>
                      <input
                        id="withdraw-code"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={wCode}
                        onChange={e => {
                          setWCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                          setWError({});
                        }}
                        className={`${inputClass(!!wError.code)} font-mono text-xl tracking-[0.4em] text-center`}
                      />
                    </Field>
                  )}
                  {!wCodeSent && wError.code && (
                    <p className="text-sm text-rose-700" role="alert">
                      {wError.code}
                    </p>
                  )}
                  {wCodeInfo && !wError.code && (
                    <p className="text-sm text-amber-900" role="status">
                      {wCodeInfo}
                    </p>
                  )}
                  <Button
                    variant={wCodeSent ? 'ghost' : 'secondary'}
                    className="w-full"
                    disabled={wCodeSending}
                    onClick={sendWithdrawalCode}
                    id="withdraw-code-send"
                  >
                    {wCodeSending ? 'Envoi…' : wCodeSent ? 'Renvoyer le code' : 'Recevoir un code'}
                  </Button>
                </div>
              )}

              </div>

              <Button variant="success" size="lg" className="w-full rounded-full" disabled={wSending} onClick={submitWithdrawal} id="withdraw-submit">
                {wSending ? 'Envoi…' : 'Retirer'}
                <ArrowRight className="w-5 h-5" aria-hidden="true" />
              </Button>
              <p className="text-center text-xs text-slate-500">
                Votre demande est traitée par l'équipe KLATA, en général dans la journée.
              </p>
            </section>
            )
          ))}

        {/* ------------------------------------------------ Mon compte */}
        {view === 'account' &&
          (() => {
            const etat = currentUser.idVerified ? 'verifie' : currentUser.hasIdDocument ? 'en-cours' : 'a-faire';
            const STYLE = {
              verifie: {
                anneau: 'ring-emerald-400',
                pastille: 'bg-emerald-400 text-emerald-950',
                badge: 'bg-emerald-400/15 text-emerald-200',
                icone: BadgeCheck,
                badgeTexte: 'Profil vérifié',
                titre: 'Identité confirmée',
                texte: 'Votre profil est vérifié avec votre pièce d’identité. Vous pouvez retirer vos récompenses.',
                bloc: 'bg-emerald-50 text-emerald-900',
                blocIcone: 'bg-emerald-100 text-emerald-700',
              },
              'en-cours': {
                anneau: 'ring-amber-300',
                pastille: 'bg-amber-300 text-amber-950',
                badge: 'bg-amber-300/15 text-amber-200',
                icone: Hourglass,
                badgeTexte: 'Vérification en cours',
                titre: 'Pièce d’identité reçue',
                texte: 'Nous vérifions votre pièce d’identité. Votre profil sera validé avant votre premier retrait.',
                bloc: 'bg-amber-50 text-amber-900',
                blocIcone: 'bg-amber-100 text-amber-700',
              },
              'a-faire': {
                anneau: 'ring-white/25',
                pastille: 'bg-slate-200 text-slate-700',
                badge: 'bg-white/10 text-indigo-100/80',
                icone: ShieldCheck,
                badgeTexte: 'Profil non vérifié',
                titre: 'Profil pas encore vérifié',
                texte: 'Votre pièce d’identité vous sera demandée avant votre premier retrait pour vérifier votre profil.',
                bloc: 'bg-slate-100 text-slate-700',
                blocIcone: 'bg-white text-slate-600',
              },
            }[etat];
            const IconeEtat = STYLE.icone;
            return (
              <>
                <section className="relative overflow-hidden rounded-[28px] px-5 sm:px-7 pt-7 pb-6 text-white text-center bg-[radial-gradient(130%_120%_at_100%_0%,#1D3A8A_0%,#0A2463_48%,#061538_100%)] shadow-[0_24px_48px_-24px_rgba(10,36,99,0.6)]">
                  <LogoWatermark className="-right-12 -top-10" size="w-56 h-56" opacity={0.07} />

                  {/* Avatar : l'anneau et la pastille disent si le profil est vérifié */}
                  <span className="relative mx-auto block w-20 h-20">
                    <span
                      className={`w-20 h-20 rounded-full bg-white/10 ring-[3px] ring-offset-4 ring-offset-[#0A2463] ${STYLE.anneau} flex items-center justify-center text-2xl font-semibold`}
                    >
                      {salutation.initiales ?? <UserRound className="w-8 h-8" aria-hidden="true" />}
                    </span>
                    <span
                      className={`absolute -bottom-1 -right-1 w-8 h-8 rounded-full ring-4 ring-[#0A2463] flex items-center justify-center ${STYLE.pastille}`}
                      aria-hidden="true"
                    >
                      <IconeEtat className="w-4 h-4" strokeWidth={2} />
                    </span>
                  </span>

                  <p className="relative mt-5 font-display text-2xl font-semibold truncate">
                    {salutation.initiales ? currentUser.fullName : 'Mon compte KLATA'}
                  </p>
                  <p className="relative mt-1 font-mono text-sm text-indigo-100/80">{telephoneLisible(currentUser.phone)}</p>
                  <p className={`relative mt-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${STYLE.badge}`}>
                    <IconeEtat className="w-4 h-4" aria-hidden="true" />
                    {STYLE.badgeTexte}
                  </p>
                </section>

                {/* État de vérification, en clair */}
                <div className={`flex items-start gap-3.5 rounded-[24px] px-4 sm:px-5 py-4 ${STYLE.bloc}`} role="status">
                  <span className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${STYLE.blocIcone}`}>
                    <IconeEtat className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold">{STYLE.titre}</p>
                    <p className="mt-0.5 text-sm leading-relaxed opacity-90">{STYLE.texte}</p>
                  </div>
                </div>

                <dl className="carte divide-y divide-slate-100 overflow-hidden">
                  {[
                    { icone: UserRound, label: 'Nom', valeur: salutation.initiales ? currentUser.fullName : 'Non renseigné' },
                    { icone: Smartphone, label: 'Numéro de téléphone', valeur: telephoneLisible(currentUser.phone), mono: true },
                    ...(currentUser.city ? [{ icone: MapPin, label: 'Ville', valeur: currentUser.city }] : []),
                  ].map(({ icone: Icone, label, valeur, mono }) => (
                    <div key={label} className="flex items-center gap-3.5 px-5 sm:px-6 py-4">
                      <span className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                        <Icone className="w-5 h-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <dt className="text-xs text-slate-500">{label}</dt>
                        <dd className={`mt-0.5 text-[15px] font-medium text-slate-900 break-words ${mono ? 'font-mono' : ''}`}>{valeur}</dd>
                      </div>
                    </div>
                  ))}
                </dl>

                <p className="px-1 text-xs leading-relaxed text-slate-500">
                  Votre numéro est la clé de votre compte : c’est avec lui que vous vous connectez.
                </p>

                <div className="carte divide-y divide-slate-100 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setActiveSection('space-settings')}
                    className="w-full flex items-center gap-3 px-5 sm:px-6 py-3.5 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                    id="account-settings-link"
                  >
                    <span className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                      <Settings className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <span className="flex-1 text-sm font-medium text-slate-800">Paramètres</span>
                    <ChevronRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
                  </button>
                  {onLogout && (
                    <button
                      type="button"
                      onClick={onLogout}
                      className="w-full flex items-center gap-3 px-5 sm:px-6 py-3.5 text-left hover:bg-rose-50/60 transition-colors cursor-pointer"
                      id="account-logout"
                    >
                      <span className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                        <LogOut className="w-5 h-5" aria-hidden="true" />
                      </span>
                      <span className="flex-1 text-sm font-semibold text-rose-700">Se déconnecter</span>
                    </button>
                  )}
                </div>
              </>
            );
          })()}

        {/* ------------------------------------------------ Paramètres */}
        {view === 'settings' && (
          <section className="carte overflow-hidden" id="space-account">
            <button
              type="button"
              onClick={onOpenLegal}
              className="w-full flex items-center gap-3 px-5 sm:px-6 py-3.5 text-left hover:bg-slate-50 transition-colors cursor-pointer"
              id="account-legal-link"
            >
              <span className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                <ScrollText className="w-5 h-5" strokeWidth={1.8} aria-hidden="true" />
              </span>
              <span className="flex-1 text-sm font-medium text-slate-800">Conditions et confidentialité</span>
              <ChevronRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
            </button>
            {!deleteOpen ? (
              <button
                type="button"
                onClick={() => {
                  setDeleteOpen(true);
                  setDeleteError('');
                }}
                className="w-full flex items-center gap-3 px-5 sm:px-6 py-3.5 border-t border-slate-100 text-left hover:bg-rose-50/60 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-rose-500"
                id="account-delete-open"
              >
                <span className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <UserX className="w-5 h-5" strokeWidth={1.8} aria-hidden="true" />
                </span>
                <span className="flex-1 text-sm font-semibold text-rose-700">Supprimer mon compte</span>
                <ChevronRight className="w-4 h-4 text-rose-300" aria-hidden="true" />
              </button>
            ) : (
              <div className="mx-4 sm:mx-5 mb-5 p-4 bg-rose-50 border border-rose-200 rounded-2xl space-y-3" id="account-delete-confirm" role="group" aria-labelledby="account-delete-title">
                <p id="account-delete-title" className="font-semibold text-rose-900">
                  Supprimer définitivement votre compte ?
                </p>
                <p className="text-sm text-rose-900/90 leading-relaxed">
                  Vos déclarations, votre historique et votre pièce d’identité seront supprimés, et vous serez déconnecté. Ce n’est
                  possible que sans dossier en cours, sans retrait en attente et avec un solde à zéro.
                </p>
                {deleteError && (
                  <p className="text-sm font-medium text-rose-800" role="alert" id="account-delete-error">
                    {deleteError}
                  </p>
                )}
                <div className="flex flex-col xs:flex-row gap-2">
                  <button
                    type="button"
                    onClick={() => void deleteAccount()}
                    disabled={deleting}
                    className="min-h-11 px-4 rounded-xl bg-rose-700 text-white text-sm font-semibold hover:bg-rose-800 disabled:opacity-60 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500"
                    id="account-delete-confirm-btn"
                  >
                    {deleting ? 'Suppression…' : 'Oui, supprimer mon compte'}
                  </button>
                  <button
                    type="button"
                    autoFocus
                    onClick={() => setDeleteOpen(false)}
                    disabled={deleting}
                    className="min-h-11 px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    Annuler
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* ------------------------------------------------ Paiements */}
        {view === 'payments' && (
          <section className="space-y-4">
            <div className="flex items-center gap-4 p-5 sm:p-6 carte">
              <span className="w-12 h-12 rounded-2xl bg-accent-50 text-accent-600 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-6 h-6" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-600">Total payé</p>
                <p className="mt-1 font-display text-3xl font-semibold leading-none tracking-tight text-slate-900"><MontantTitre valeur={paidOut} /></p>
              </div>
            </div>

            <ul className="carte divide-y divide-slate-100 overflow-hidden">
              {asOwner
                .filter(d => d.isPaid)
                .map(d => (
                  <li key={d.id} className="flex items-center gap-3.5 px-4 sm:px-5 py-4">
                    <span className="w-11 h-11 rounded-2xl bg-accent-50 text-accent-600 flex items-center justify-center shrink-0">
                      <ArrowUpRight className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-slate-900 truncate">{d.docName}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        {d.date}
                        <StatusChip tone="emerald">Payé</StatusChip>
                      </span>
                    </span>
                    <span className="font-chiffre tabular-nums text-[15px] font-semibold text-slate-800 shrink-0">−{fcfa(rewardFor(d).total)}</span>
                  </li>
                ))}
              {asOwner.filter(d => d.isPaid).length === 0 && (
                <li className="px-6 py-9 text-center">
                  <IllustrationVide sujet="argent" />
                  <p className="mt-4 text-sm font-semibold text-slate-800">Vous n'avez encore rien payé.</p>
                  <p className="mt-1 text-xs text-slate-400">Les récompenses que vous payez apparaîtront ici.</p>
                </li>
              )}
            </ul>
          </section>
        )}

        {/* ------------------------------------------------ Payer */}
        {view === 'pay' &&
          (payingDemande ? (
            payDone ? (
              <section className="carte px-6 py-8 text-center">
                <span className="mx-auto w-16 h-16 rounded-full bg-gradient-to-b from-[#22C38E] to-[#047857] text-white flex items-center justify-center ring-8 ring-emerald-50 shadow-[0_10px_20px_-8px_rgba(4,120,87,0.5)]">
                  <ShieldCheck className="w-8 h-8" aria-hidden="true" />
                </span>
                <p className="mt-6 text-xs font-semibold uppercase tracking-[0.16em] text-slate-600">Paiement confirmé</p>
                <p className="mt-2 font-display text-2xl font-semibold tracking-tight text-slate-900">Récompense consignée</p>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">
                  L'argent est bloqué chez KLATA. La personne va déposer la pièce au commissariat et vous recevrez le
                  rendez-vous.
                </p>
                <Button
                  size="lg"
                  className="mt-7 w-full rounded-full"
                  onClick={() => {
                    setPayDone(false);
                    setActiveSection('space');
                  }}
                >
                  Retour à mon espace
                </Button>
              </section>
            ) : (
              <section className="space-y-4">
                {/* Montant à payer */}
                <div className="relative overflow-hidden rounded-[28px] px-5 sm:px-7 py-6 text-white bg-[radial-gradient(130%_120%_at_100%_0%,#1D3A8A_0%,#0A2463_48%,#061538_100%)] shadow-[0_24px_48px_-24px_rgba(10,36,99,0.6)]">
                  <LogoWatermark className="-right-10 -top-10" size="w-44 h-44" opacity={0.07} />
                  <p className="relative text-xs font-semibold uppercase tracking-[0.16em] text-indigo-100/80">{payingDemande.docName}</p>
                  <p className="relative mt-2 font-display text-4xl font-semibold leading-none tracking-tight">
                    <MontantTitre valeur={payTotal} />
                  </p>
                  {tip > 0 && <p className="relative mt-2 text-sm text-indigo-100/80">dont {fcfa(tip)} de pourboire</p>}
                  <p className="relative mt-4 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-indigo-50">
                    <ShieldCheck className="w-4 h-4 text-emerald-300" aria-hidden="true" />
                    Bloqué chez KLATA jusqu'à la remise
                  </p>
                </div>

                <div className="carte p-5 sm:p-6 space-y-6">
                  <fieldset>
                    <legend className="text-sm font-semibold text-slate-900">Un pourboire pour la personne qui a trouvé votre pièce ?</legend>
                    <p className="mt-0.5 text-xs text-slate-500">Facultatif, versé en entier.</p>
                    <div className="mt-3 grid grid-cols-4 gap-2">
                      {[0, 500, 1000, 2000].map(amount => (
                        <button
                          key={amount}
                          type="button"
                          role="radio"
                          aria-checked={tip === amount}
                          onClick={() => setTip(amount)}
                          className={`min-h-12 px-1 rounded-2xl text-sm font-semibold cursor-pointer transition ${
                            tip === amount ? 'bg-emerald-50 text-emerald-800 ring-2 ring-emerald-600' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {amount === 0 ? 'Non merci' : `+${amount.toLocaleString('fr-FR')}`}
                        </button>
                      ))}
                    </div>
                  </fieldset>

                  <PaymentMethodPicker value={payMethod} onChange={setPayMethod} disabled={isPaying} />

                  <p className="flex items-start gap-3 rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-700">
                    <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0 text-indigo-600" aria-hidden="true" />
                    <span>
                      {payMethod
                        ? `Vous allez être redirigé vers ${paymentMethodName(payMethod)} pour valider le paiement, puis ramené sur KLATA. `
                        : 'Choisissez votre moyen de paiement. '}
                      L'argent reste bloqué chez KLATA jusqu'à la remise de la pièce au commissariat.
                    </span>
                  </p>

                  {payError && (
                    <p className="text-sm text-rose-700" role="alert">
                      {payError}
                    </p>
                  )}
                </div>

                <Button
                  variant="success"
                  size="lg"
                  className="w-full rounded-full"
                  disabled={isPaying || !payMethod}
                  onClick={submitPayment}
                  id="pay-submit"
                >
                  {isPaying ? (
                    <>
                      <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" aria-hidden="true" />
                      Paiement…
                    </>
                  ) : (
                    <>
                      <Coins className="w-5 h-5" aria-hidden="true" />
                      Payer {fcfa(payTotal)}{payMethod ? ` avec ${paymentMethodName(payMethod)}` : ''}
                    </>
                  )}
                </Button>
              </section>
            )
          ) : (
            <section className="carte px-6 py-9 text-center">
              <IllustrationVide sujet="argent" />
              <p className="mt-4 text-sm font-semibold text-slate-800">Aucun dossier à payer.</p>
            </section>
          ))}
      </div>

      {/* Paiements : frais d'activation d'une annonce, pack */}
      <AnimatePresence>
        {feeFor && (
          <FeePaymentModal
            isPaying={feeBusy}
            onConfirm={method => void confirmFee(method)}
            onCancel={() => setFeeFor(null)}
            error={feeError}
          />
        )}
        {packToPay && (
          <PaymentModal
            label={packToPay.offer ? `Pack de ${packToPay.offer.dossiers.length} pièces` : 'Paiement du pack'}
            amount={packToPay.amount}
            isPaying={packBusy}
            onConfirm={method => void confirmPack(method)}
            onCancel={() => setPackToPay(null)}
            confirmId="confirm-pack-payment-btn"
            error={packError}
          >
            <p className="mt-2 text-sm text-slate-600">
              L'argent reste bloqué chez KLATA jusqu'à la remise des pièces au commissariat.
            </p>
          </PaymentModal>
        )}
      </AnimatePresence>

      {/* Rendez-vous de dépôt */}
      <AnimatePresence>
        {planFor && (
          <div
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
            onClick={() => setPlanFor(null)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="plan-title"
              initial={{ opacity: 0, y: 32 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 32 }}
              onClick={e => e.stopPropagation()}
              className="w-full sm:max-w-md max-h-[92vh] flex flex-col bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden"
            >
              <div className="flex items-start justify-between gap-4 p-5 border-b border-slate-200">
                <h2 id="plan-title" className="text-xl font-semibold text-slate-900">
                  Quand irez-vous déposer ?
                </h2>
                <button
                  type="button"
                  onClick={() => setPlanFor(null)}
                  className="p-2 -mr-2 text-slate-500 hover:text-slate-900 cursor-pointer"
                  aria-label="Fermer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-6">
                <div>
                  <p className="text-sm font-medium text-slate-800">Quel commissariat ?</p>
                  {cities.length > 1 && (
                    <select
                      aria-label="Ville"
                      value={planCity}
                      onChange={e => {
                        setPlanCity(e.target.value);
                        setShowAllStations(false);
                      }}
                      className="mt-2 w-full min-h-11 px-3 rounded-xl border border-slate-300 bg-white"
                    >
                      <option value="">Toutes les villes</option>
                      {cities.map(city => (
                        <option key={city} value={city}>
                          {city}
                        </option>
                      ))}
                    </select>
                  )}
                  {stations.length === 0 && (
                    <div className="mt-2 p-4 bg-slate-50 rounded-2xl text-sm text-slate-700 space-y-2" role="status">
                      <p>{stationsError ? 'La liste des commissariats n’a pas pu être chargée.' : 'Chargement des commissariats…'}</p>
                      {stationsError && (
                        <button type="button" onClick={reloadStations} className="min-h-11 font-semibold text-indigo-700 cursor-pointer">
                          Réessayer
                        </button>
                      )}
                    </div>
                  )}
                  <ul className="mt-2 space-y-2">
                    {(showAllStations ? cityStations : cityStations.slice(0, 4)).map(c => {
                      const active = planStation?.id === c.id;
                      return (
                        <li key={c.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setPlanStation(c);
                              setPlanError('');
                              // Le jour choisi peut ne plus être possible pour ce poste (week-end)
                              const slots = depositSlots(planFor.depositDeadlineIso, c.openWeekend ?? false, new Date(), holidays ?? []);
                              const day = slots.find(slot => slot.date === planDate);
                              if (!day) setPlanDate('');
                              if (!day || !day.times.includes(planTime)) setPlanTime('');
                            }}
                            className={`w-full flex items-center gap-3 p-4 min-h-16 rounded-2xl border text-left cursor-pointer transition-colors ${
                              active ? 'border-indigo-600 bg-indigo-50' : 'border-slate-200 hover:border-indigo-300'
                            }`}
                          >
                            <Landmark className={`w-5 h-5 shrink-0 ${active ? 'text-indigo-600' : 'text-slate-500'}`} aria-hidden="true" />
                            <span className="min-w-0">
                              <span className="block font-medium text-slate-900 truncate">{c.name}</span>
                              <span className="block text-sm text-slate-500 truncate">{c.address}</span>
                            </span>
                            {active && <Check className="w-5 h-5 ml-auto text-indigo-600 shrink-0" aria-hidden="true" />}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  {cityStations.length > 4 && (
                    <button
                      type="button"
                      onClick={() => setShowAllStations(v => !v)}
                      className="mt-2 min-h-11 text-sm font-medium text-indigo-700 cursor-pointer"
                    >
                      {showAllStations ? 'Moins de postes' : `Voir les ${cityStations.length - 4} autres postes`}
                    </button>
                  )}
                </div>

                <div>
                  <p className="text-sm font-medium text-slate-800">Quel jour ?</p>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {planSlots.length === 0 && (
                      <p className="col-span-3 text-sm text-rose-700">
                        Plus aucun créneau avant la date limite. Contactez KLATA.
                      </p>
                    )}
                    {planSlots.map(day => {
                      const active = planDate === day.date;
                      return (
                        <button
                          key={day.date}
                          type="button"
                          onClick={() => {
                            setPlanDate(day.date);
                            if (!day.times.includes(planTime)) setPlanTime('');
                            setPlanError('');
                          }}
                          className={`p-3 min-h-20 rounded-2xl border text-center cursor-pointer transition-colors ${
                            active ? 'border-indigo-600 bg-indigo-50' : 'border-slate-200 hover:border-indigo-300'
                          }`}
                        >
                          <span className="block font-semibold text-slate-900">{day.label}</span>
                          <span className="block text-xs text-slate-500">{day.detail}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="text-sm font-medium text-slate-800">À quelle heure ?</p>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {!planDay && <p className="col-span-3 text-sm text-slate-500">Choisissez d'abord le jour.</p>}
                    {(planDay?.times ?? []).map(time => {
                      const active = planTime === time;
                      return (
                        <button
                          key={time}
                          type="button"
                          onClick={() => {
                            setPlanTime(time);
                            setPlanError('');
                          }}
                          className={`min-h-12 rounded-xl border font-mono text-base cursor-pointer transition-colors ${
                            active
                              ? 'border-indigo-600 bg-indigo-50 text-indigo-800 font-semibold'
                              : 'border-slate-200 text-slate-700 hover:border-indigo-300'
                          }`}
                        >
                          {time}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {planFor.depositDeadlineDay && (
                  <p className="text-sm text-slate-600">
                    Le propriétaire sera prévenu. La pièce doit être déposée avant {planFor.depositDeadlineDay}.
                  </p>
                )}

                {planError && (
                  <p className="text-sm text-rose-700" role="alert">
                    {planError}
                  </p>
                )}
              </div>

              <div className="p-4 border-t border-slate-200 pb-[max(1rem,env(safe-area-inset-bottom))]">
                <Button size="lg" className="w-full" disabled={planSaving} onClick={confirmPlan} id="plan-confirm-btn">
                  <Check className="w-5 h-5" aria-hidden="true" />
                  Confirmer le rendez-vous
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modifier une déclaration */}
      <AnimatePresence>
        {editing && (
          <div
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
            onClick={() => !editSaving && setEditing(null)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="edit-title"
              initial={{ opacity: 0, y: 32 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 32 }}
              onClick={e => e.stopPropagation()}
              className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4"
            >
              <div className="flex items-start justify-between gap-4">
                <h2 id="edit-title" className="text-xl font-semibold text-slate-900">
                  Modifier la déclaration
                </h2>
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="p-2 -mr-2 text-slate-500 hover:text-slate-900 cursor-pointer"
                  aria-label="Fermer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <Field id="edit-date" label={editing.kind === 'loss' ? 'Date de la perte' : 'Date de découverte'} required>
                <input
                  id="edit-date"
                  type="date"
                  value={editing.date}
                  max={new Date().toISOString().split('T')[0]}
                  onChange={e => setEditing({ ...editing, date: e.target.value })}
                  className={inputClass(false)}
                />
              </Field>
              <Field id="edit-place" label={editing.kind === 'loss' ? 'Lieu de la perte' : 'Lieu de découverte'} required>
                <input
                  id="edit-place"
                  value={editing.place}
                  onChange={e => setEditing({ ...editing, place: e.target.value })}
                  className={inputClass(false)}
                />
              </Field>
              <Field id="edit-description" label="Précisions">
                <textarea
                  id="edit-description"
                  rows={3}
                  value={editing.description}
                  onChange={e => setEditing({ ...editing, description: e.target.value })}
                  className={`${inputClass(false)} py-3 resize-none`}
                />
              </Field>
              <p className="text-xs text-slate-500">
                Le nom et le numéro ne se modifient pas : supprimez la déclaration et refaites-la en cas d'erreur.
              </p>
              {editError && (
                <p className="text-sm text-rose-700" role="alert">
                  {editError}
                </p>
              )}
              <Button size="lg" className="w-full" disabled={editSaving} onClick={saveEdit}>
                {editSaving ? 'Enregistrement…' : 'Enregistrer'}
              </Button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Ma déclaration de perte, en détail */}
      <AnimatePresence>
        {voirPerte && (
          <div
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
            onClick={() => setVoirPerteId(null)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="voir-perte-titre"
              initial={{ opacity: 0, y: 32 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 32 }}
              onClick={e => e.stopPropagation()}
              className="w-full sm:max-w-md max-h-[92vh] flex flex-col bg-white rounded-t-[28px] sm:rounded-[28px] overflow-hidden"
            >
              <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  {(() => {
                    const Icone = docIcon(voirPerte.documentTypeId);
                    return (
                      <span className="w-12 h-12 rounded-2xl bg-gradient-to-br from-accent-50 to-orange-100/70 text-accent-700 flex items-center justify-center shrink-0">
                        <Icone className="w-6 h-6" strokeWidth={1.5} aria-hidden="true" />
                      </span>
                    );
                  })()}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-700">
                      {SHORT_DOC_NAMES[voirPerte.documentTypeId] ?? voirPerte.documentTypeId}
                    </p>
                    <h2 id="voir-perte-titre" className="mt-0.5 font-display text-xl font-semibold text-slate-900 truncate">
                      {voirPerte.ownerName}
                    </h2>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setVoirPerteId(null)}
                  className="w-10 h-10 -mr-1 shrink-0 rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
                  aria-label="Fermer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-5">
                <dl className="rounded-3xl bg-slate-50 divide-y divide-slate-200/70">
                  {[
                    { icone: UserRound, label: 'Nom sur le document', valeur: voirPerte.ownerName },
                    ...(voirPerte.ownerBirthDate
                      ? [
                          {
                            icone: CalendarDays,
                            label: 'Né(e) le',
                            valeur: `${dateFr(voirPerte.ownerBirthDate)}${voirPerte.ownerBirthPlace ? ` à ${voirPerte.ownerBirthPlace}` : ''}`,
                          },
                        ]
                      : []),
                    ...(voirPerte.documentNumber
                      ? [{ icone: FileText, label: 'Numéro du document', valeur: voirPerte.documentNumber, mono: true }]
                      : []),
                    { icone: CalendarDays, label: 'Perdu le', valeur: dateFr(voirPerte.lostDate) },
                    { icone: MapPin, label: 'Lieu', valeur: voirPerte.lostPlace },
                  ].map(({ icone: Icone, label, valeur, mono }) => (
                    <div key={label} className="flex items-start gap-3 px-4 py-3">
                      <Icone className="w-[18px] h-[18px] mt-0.5 shrink-0 text-slate-400" aria-hidden="true" />
                      <div className="min-w-0">
                        <dt className="text-xs text-slate-500">{label}</dt>
                        <dd className={`mt-0.5 text-[15px] font-medium text-slate-900 break-words ${mono ? 'font-mono' : ''}`}>{valeur}</dd>
                      </div>
                    </div>
                  ))}
                </dl>

                {voirPerte.description && (
                  <section>
                    <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Comment je l’ai perdu</h3>
                    <p className="mt-2 text-[15px] leading-relaxed text-slate-700 whitespace-pre-line">{voirPerte.description}</p>
                  </section>
                )}

                <p className="flex items-center justify-between gap-3 text-xs text-slate-500">
                  <span>Déclaré le {new Date(voirPerte.createdAt).toLocaleDateString('fr-FR')}</span>
                  <StatusChip tone={statutPerte(voirPerte).tone} pulse={statutPerte(voirPerte).pulse}>
                    {statutPerte(voirPerte).label}
                  </StatusChip>
                </p>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Ma déclaration de document trouvé, en détail */}
      <AnimatePresence>
        {voirTrouve && (
          <div
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
            onClick={() => setVoirTrouveId(null)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="voir-trouve-titre"
              initial={{ opacity: 0, y: 32 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 32 }}
              onClick={e => e.stopPropagation()}
              className="w-full sm:max-w-md max-h-[92vh] flex flex-col bg-white rounded-t-[28px] sm:rounded-[28px] overflow-hidden"
            >
              <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
                    {SHORT_DOC_NAMES[voirTrouve.documentTypeId] ?? voirTrouve.documentTypeId}
                  </p>
                  <h2 id="voir-trouve-titre" className="mt-1 font-display text-xl font-semibold text-slate-900 truncate">
                    {voirTrouve.ownerName}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setVoirTrouveId(null)}
                  className="w-10 h-10 -mr-1 shrink-0 rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
                  aria-label="Fermer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-5">
                <PhotoCarousel
                  photos={(() => {
                    const nom = SHORT_DOC_NAMES[voirTrouve.documentTypeId] ?? 'Pièce';
                    const photos: CarouselPhoto[] = [];
                    if (voirTrouve.photoUrl) photos.push({ url: voirTrouve.photoUrl, label: `${nom} · Recto` });
                    if (voirTrouve.photoVersoUrl) photos.push({ url: voirTrouve.photoVersoUrl, label: `${nom} · Verso` });
                    return photos.length > 0 ? photos : [{ label: 'Photo non fournie' }];
                  })()}
                  onRenouveler={renouvelerPhotos}
                />

                <dl className="rounded-3xl bg-slate-50 divide-y divide-slate-200/70">
                  {[
                    { icone: UserRound, label: 'Nom sur le document', valeur: voirTrouve.ownerName },
                    ...(voirTrouve.documentNumber
                      ? [{ icone: FileText, label: 'Numéro du document', valeur: voirTrouve.documentNumber, mono: true }]
                      : []),
                    { icone: CalendarDays, label: 'Trouvé le', valeur: dateFr(voirTrouve.foundDate) },
                    { icone: MapPin, label: 'Lieu', valeur: voirTrouve.foundPlace },
                  ].map(({ icone: Icone, label, valeur, mono }) => (
                    <div key={label} className="flex items-start gap-3 px-4 py-3">
                      <Icone className="w-[18px] h-[18px] mt-0.5 shrink-0 text-slate-400" aria-hidden="true" />
                      <div className="min-w-0">
                        <dt className="text-xs text-slate-500">{label}</dt>
                        <dd className={`mt-0.5 text-[15px] font-medium text-slate-900 break-words ${mono ? 'font-mono' : ''}`}>{valeur}</dd>
                      </div>
                    </div>
                  ))}
                </dl>

                {voirTrouve.description && (
                  <section>
                    <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Comment je l’ai trouvé</h3>
                    <p className="mt-2 text-[15px] leading-relaxed text-slate-700 whitespace-pre-line">{voirTrouve.description}</p>
                  </section>
                )}

                <p className="flex items-center justify-between gap-3 text-xs text-slate-500">
                  <span>Déclaré le {new Date(voirTrouve.createdAt).toLocaleDateString('fr-FR')}</span>
                  <StatusChip tone={statutTrouvaille(voirTrouve).tone} pulse={statutTrouvaille(voirTrouve).pulse}>
                    {statutTrouvaille(voirTrouve).label}
                  </StatusChip>
                </p>

                {!voirTrouve.isFeePaid && voirTrouve.status === 'En attente' && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = voirTrouve.id;
                      setVoirTrouveId(null);
                      activateFound(id);
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 h-12 rounded-full bg-gradient-to-b from-[#1D3A8A] to-[#0A2463] text-white text-sm font-semibold shadow-[0_8px_18px_-8px_rgba(10,36,99,0.6)] hover:brightness-110 active:scale-[0.99] transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                  >
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                    Activer · 100 FCFA
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Photo en grand */}
      <AnimatePresence>
        {zoomUrl && (
          <div className="fixed inset-0 z-50 bg-slate-900/90 flex items-center justify-center p-4" onClick={() => setZoomPhoto(null)}>
            <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="max-w-full">
              <PhotoSignee
                src={zoomUrl.url}
                alt={zoomUrl.label}
                className="max-h-[85vh] max-w-full rounded-2xl"
                fallbackClassName="w-[min(20rem,calc(100vw-2rem))] h-60 rounded-2xl"
                onRenouveler={renouvelerPhotos}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Avis */}
      <AnimatePresence>
        {reviewFor && (
          <div
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
            onClick={() => setReviewFor(null)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={{ opacity: 0, y: 32 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 32 }}
              onClick={e => e.stopPropagation()}
              className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
            >
              <div className="flex items-start justify-between gap-4">
                <h2 className="text-xl font-semibold text-slate-900">Votre avis</h2>
                <button
                  type="button"
                  onClick={() => setReviewFor(null)}
                  className="p-2 -mr-2 text-slate-500 hover:text-slate-900 cursor-pointer"
                  aria-label="Fermer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mt-4">
                <TestimonialForm
                  demande={reviewFor}
                  onSubmit={(rating, text) => submitReview(reviewFor, rating, text)}
                  onSkip={() => skipReview(reviewFor)}
                />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
