import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Camera,
  Check,
  X,
  Coins,
  Landmark,
  HandHeart,
  Search,
  ArrowRight,
  ArrowLeft,
  Banknote,
  Hourglass,
  CalendarClock,
  ImageOff,
} from 'lucide-react';
import { User, DeclarationDecouverte, DeclarationPerte, Demande, Testimonial } from '../types';
import { DOCUMENT_CONFIGS, getDocumentPricing } from '../data';
import Button from './ui/Button';
import { Field, inputClass, PhotoSlot, SHORT_DOC_NAMES, docIcon } from './declaration/formKit';
import TestimonialForm from './TestimonialForm';
import RetrievalQr from './ui/RetrievalQr';
import { MIN_WITHDRAWAL, WITHDRAW_METHODS, Withdrawal, WithdrawMethod, methodName } from './inventor/withdrawals';
import { depositDays, DEPOSIT_TIMES, depositDeadline, appointmentLabel } from './inventor/depositSlots';
import { STATION_OPTIONS } from './commissariat/stations';

const COMMISSARIATS = STATION_OPTIONS;

export type InventorView = 'home' | 'requests' | 'wallet' | 'withdraw';

interface InventorDashboardProps {
  /** Page affichée : accueil, demandes ou argent */
  view?: InventorView;
  /** Retour à l'accueil de l'espace */
  onBack?: () => void;
  /** Retraits déjà effectués */
  withdrawals: Withdrawal[];
  setWithdrawals: React.Dispatch<React.SetStateAction<Withdrawal[]>>;
  currentUser: User;
  foundDeclarations: DeclarationDecouverte[];
  lossDeclarations: DeclarationPerte[];
  onAddFoundDeclaration: (newDec: Omit<DeclarationDecouverte, 'id' | 'userId' | 'createdAt' | 'status' | 'isFeePaid'>) => void;
  setActiveSection: (section: string) => void;
  activeSubTab?: string;
  demandes: Demande[];
  setDemandes: React.Dispatch<React.SetStateAction<Demande[]>>;
  onAddTestimonial: (testimonial: Omit<Testimonial, 'id' | 'date'>) => void;
}

const fcfa = (n: number) => `${n.toLocaleString('fr-FR')} F`;

/** Récompense due à l'inventeur pour un dossier. */
const rewardFor = (demande: Demande) => {
  const config = DOCUMENT_CONFIGS.find(
    c => demande.docName.toLowerCase().includes(c.id) || c.name.toLowerCase().includes(demande.docName.toLowerCase())
  );
  const pricing = getDocumentPricing(config?.id || demande.docName);
  return { total: pricing.rewardAmount, share: demande.inventeurPaidAmount || pricing.inventorShare };
};

/** Étape en cours d'un dossier, de la déclaration au paiement. */
const stepOf = (d: Demande) => (d.isReleased ? 4 : d.isDeposited ? 3 : d.isPaid ? 2 : 1);

const STEP_ICONS = [HandHeart, Coins, Landmark, Check];
const STEP_LABELS = ['Propriétaire', 'Argent bloqué', 'Déposée', 'Payé'];

function StepTrack({ step }: { step: number }) {
  return (
    <ol className="flex items-center gap-1" aria-label={`Étape ${step} sur 4`}>
      {STEP_ICONS.map((Icon, i) => {
        const index = i + 1;
        const done = step >= index;
        return (
          <li key={STEP_LABELS[i]} className="flex items-center gap-1">
            <span
              title={STEP_LABELS[i]}
              className={`w-9 h-9 rounded-full flex items-center justify-center ${done ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-400'}`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
            </span>
            {i < 3 && <span className={`w-4 h-1 rounded-full ${step > index ? 'bg-emerald-600' : 'bg-slate-200'}`} aria-hidden="true" />}
          </li>
        );
      })}
    </ol>
  );
}

export default function InventorDashboard({
  view = 'home',
  onBack,
  withdrawals,
  setWithdrawals,
  currentUser,
  foundDeclarations,
  setActiveSection,
  demandes,
  setDemandes,
  onAddTestimonial,
}: InventorDashboardProps) {
  // Dépôt au commissariat
  const [depositFor, setDepositFor] = useState<Demande | null>(null);

  // Rendez-vous de dépôt annoncé au propriétaire
  const [planFor, setPlanFor] = useState<Demande | null>(null);
  const [planStation, setPlanStation] = useState<(typeof COMMISSARIATS)[number] | null>(null);
  const [planDate, setPlanDate] = useState<string>('');
  const [planTime, setPlanTime] = useState<string>('');
  const [planError, setPlanError] = useState('');
  const [commissariatQuery, setCommissariatQuery] = useState('');
  const [chosenCommissariat, setChosenCommissariat] = useState<(typeof COMMISSARIATS)[number] | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);

  const [reviewFor, setReviewFor] = useState<Demande | null>(null);
  const [zoomPhoto, setZoomPhoto] = useState<string | null>(null);

  // Retrait
  const [wAmount, setWAmount] = useState('');
  const [wMethod, setWMethod] = useState<WithdrawMethod>('wave');
  const [wPhone, setWPhone] = useState(currentUser.phone ?? '');
  const [wError, setWError] = useState<Record<string, string>>({});
  const [wSending, setWSending] = useState(false);
  const [wDone, setWDone] = useState<Withdrawal | null>(null);

  const myDeclarations = foundDeclarations.filter(d => d.userId === currentUser.id || d.userId === 'user-inventeur-1');
  const pending = demandes.filter(d => d.status === 'pending');
  const inProgress = demandes.filter(d => d.status === 'accepted' && !d.isReleased);
  const paid = demandes.filter(d => d.isReleased);

  const isHome = view === 'home';
  const isRequests = view === 'requests';
  const isWallet = view === 'wallet';
  const isWithdraw = view === 'withdraw';

  const awaitingPickup = inProgress.find(d => d.isDeposited && d.depositCode);

  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const toReceive = inProgress.filter(d => d.isPaid).reduce((sum, d) => sum + rewardFor(d).share, 0);
  const received = paid.reduce((sum, d) => sum + rewardFor(d).share, 0);
  const withdrawn = withdrawals.reduce((sum, w) => sum + w.amount, 0);
  const balance = Math.max(0, received - withdrawn);

  const submitWithdrawal = () => {
    const amount = Number(wAmount.replace(/\s/g, '')) || 0;
    const digits = wPhone.replace(/\D/g, '');
    const errors: Record<string, string> = {};
    if (!amount) errors.amount = 'Indiquez un montant.';
    else if (amount < MIN_WITHDRAWAL) errors.amount = `Minimum ${fcfa(MIN_WITHDRAWAL)}.`;
    else if (amount > balance) errors.amount = `Vous avez ${fcfa(balance)}.`;
    if (digits.length < 8) errors.phone = 'Numéro incomplet.';
    if (Object.keys(errors).length > 0) {
      setWError(errors);
      document.getElementById(errors.amount ? 'withdraw-amount' : 'withdraw-phone')?.focus();
      return;
    }

    setWError({});
    setWSending(true);
    setTimeout(() => {
      const withdrawal: Withdrawal = {
        id: `wd-${Date.now()}`,
        amount,
        method: wMethod,
        phone: wPhone.trim(),
        createdAt: new Date().toISOString(),
      };
      setWithdrawals(prev => [withdrawal, ...prev]);
      setWSending(false);
      setWDone(withdrawal);
      setWAmount('');
    }, 1400);
  };

  // Mouvements : récompenses reçues et retraits, du plus récent au plus ancien
  const movements = [
    ...paid.map(d => ({
      id: d.id,
      kind: 'in' as const,
      label: d.docName,
      date: d.releasedAt ?? '',
      amount: rewardFor(d).share,
      demande: d,
    })),
    ...withdrawals.map(w => ({
      id: w.id,
      kind: 'out' as const,
      label: `Retrait ${methodName(w.method)}`,
      date: new Date(w.createdAt).toLocaleDateString('fr-FR'),
      amount: w.amount,
      demande: undefined,
    })),
  ];

  const answerDemande = (id: string, accept: boolean) =>
    setDemandes(prev => prev.map(d => (d.id === id ? { ...d, status: accept ? 'accepted' : 'declined' } : d)));

  const markOwnerPaid = (id: string) => {
    const limit = depositDeadline();
    setDemandes(prev =>
      prev.map(d =>
        d.id === id ? { ...d, isPaid: true, depositDeadlineDate: limit.date, depositDeadlineDay: limit.day } : d
      )
    );
  };

  const openPlan = (demande: Demande) => {
    setPlanFor(demande);
    setPlanStation(COMMISSARIATS.find(c => c.name === demande.plannedDepositStation) ?? null);
    setPlanDate(demande.plannedDepositDate ?? '');
    setPlanTime(demande.plannedDepositTime ?? '');
    setPlanError('');
    setCommissariatQuery('');
  };

  const confirmPlan = () => {
    if (!planFor) return;
    if (!planStation) {
      setPlanError('Choisissez le commissariat.');
      return;
    }
    if (!planDate) {
      setPlanError('Choisissez le jour.');
      return;
    }
    if (!planTime) {
      setPlanError("Choisissez l'heure.");
      return;
    }

    const chosenDay = depositDays().find(d => d.date === planDate);
    setDemandes(prev =>
      prev.map(d =>
        d.id === planFor.id
          ? {
              ...d,
              plannedDepositDate: planDate,
              plannedDepositDay: chosenDay?.label,
              plannedDepositDetail: chosenDay?.detail,
              plannedDepositTime: planTime,
              plannedDepositStation: planStation.name,
              commissariatName: planStation.name,
              commissariatAddress: planStation.address,
            }
          : d
      )
    );
    setPlanFor(null);
  };

  const confirmDeposit = () => {
    if (!depositFor || !chosenCommissariat) return;
    const now = new Date();
    const code = `DEP-${Math.floor(100000 + Math.random() * 900000)}`;
    setDemandes(prev =>
      prev.map(d =>
        d.id === depositFor.id
          ? {
              ...d,
              isDeposited: true,
              commissariatName: chosenCommissariat.name,
              commissariatAddress: chosenCommissariat.address,
              depositCode: code,
              inventeurCode: code,
              depositedAtDate: now.toLocaleDateString('fr-FR'),
              depositedAtTime: now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
              receiptImage: receipt ?? undefined,
            }
          : d
      )
    );
    setDepositFor(null);
    setChosenCommissariat(null);
    setReceipt(null);
    setCommissariatQuery('');
  };

  const simulateRelease = (demande: Demande) => {
    const { total } = rewardFor(demande);
    setDemandes(prev =>
      prev.map(d =>
        d.id === demande.id
          ? {
              ...d,
              isReleased: true,
              releasedAt: new Date().toLocaleDateString('fr-FR'),
              inventeurPaidAmount: Math.floor(total * 0.9),
              klataFeeAmount: Math.floor(total * 0.1),
            }
          : d
      )
    );
  };

  const filteredCommissariats = COMMISSARIATS.filter(c =>
    `${c.name} ${c.address}`.toLowerCase().includes(commissariatQuery.toLowerCase().trim())
  );

  return (
    <div className="bg-slate-50 min-h-[calc(100vh-4rem)] py-5 sm:py-8">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-6">
        {/* Retour, sur les pages Demandes et Argent */}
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
              {isRequests ? 'Quelqu’un réclame une pièce' : isWithdraw ? 'Retirer mon argent' : 'Mon argent'}
            </h1>
          </header>
        )}

        {/* Argent : solde disponible */}
        {isWallet && (
          <section className="-mx-4 sm:mx-0 px-4 sm:px-6 py-5 bg-indigo-900 text-white sm:rounded-3xl">
            <p className="text-sm text-indigo-100/80">Mon solde</p>
            <p className="font-display text-4xl sm:text-5xl font-semibold leading-none">{fcfa(balance)}</p>
            {toReceive > 0 && <p className="mt-2 text-sm text-indigo-100/80">{fcfa(toReceive)} encore à recevoir</p>}

            <Button
              variant="success"
              size="lg"
              className="mt-5 w-full"
              disabled={balance < MIN_WITHDRAWAL}
              onClick={() => setActiveSection('inventor-withdraw')}
            >
              <Banknote className="w-5 h-5" aria-hidden="true" />
              Retirer mon argent
            </Button>
            {balance < MIN_WITHDRAWAL && (
              <p className="mt-2 text-center text-sm text-indigo-100/70">Retrait possible à partir de {fcfa(MIN_WITHDRAWAL)}.</p>
            )}
          </section>
        )}

        {/* Retrait */}
        {isWithdraw && (
          wDone ? (
            <section className="p-6 bg-white border border-slate-200 rounded-3xl text-center">
              <span className="mx-auto w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <Check className="w-7 h-7" aria-hidden="true" />
              </span>
              <p className="mt-4 font-display text-3xl font-semibold text-slate-900">{fcfa(wDone.amount)}</p>
              <p className="mt-2 text-slate-700">
                Envoyés sur {methodName(wDone.method)}
                <br />
                <span className="font-mono">{wDone.phone}</span>
              </p>
              <p className="mt-2 text-sm text-slate-500">Vous recevez un SMS de confirmation.</p>
              <Button
                size="lg"
                className="mt-6 w-full"
                onClick={() => {
                  setWDone(null);
                  setActiveSection('inventor-wallet');
                }}
              >
                Terminer
              </Button>
            </section>
          ) : (
            <section className="p-5 sm:p-6 bg-white border border-slate-200 rounded-3xl space-y-5">
              <div className="p-4 bg-slate-50 rounded-2xl text-center">
                <p className="text-sm text-slate-600">Disponible</p>
                <p className="font-display text-3xl font-semibold text-slate-900">{fcfa(balance)}</p>
              </div>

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
                  className={`${inputClass(!!wError.amount)} font-mono text-2xl h-16 text-center`}
                />
              </Field>

              <button
                type="button"
                onClick={() => {
                  setWAmount(String(balance));
                  setWError({});
                }}
                className="w-full min-h-11 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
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
                      className={`flex flex-col items-center gap-2 p-3 min-h-24 rounded-2xl border cursor-pointer transition-colors ${
                        wMethod === m.id ? 'border-emerald-600 bg-emerald-50' : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <img src={m.logo} alt="" referrerPolicy="no-referrer" className="w-10 h-10 rounded-xl object-cover" />
                      <span className="text-xs font-medium text-slate-700 text-center leading-tight">{m.name}</span>
                    </button>
                  ))}
                </div>
              </fieldset>

              <Field id="withdraw-phone" label="Numéro à créditer" required error={wError.phone}>
                <input
                  id="withdraw-phone"
                  type="tel"
                  inputMode="tel"
                  value={wPhone}
                  onChange={e => {
                    setWPhone(e.target.value);
                    setWError({});
                  }}
                  placeholder="07 45 21 11 89"
                  className={`${inputClass(!!wError.phone)} font-mono`}
                />
              </Field>

              <Button variant="success" size="lg" className="w-full" disabled={wSending} onClick={submitWithdrawal}>
                {wSending ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" aria-hidden="true" />
                    Envoi…
                  </>
                ) : (
                  <>
                    <Banknote className="w-5 h-5" aria-hidden="true" />
                    Retirer
                  </>
                )}
              </Button>
            </section>
          )
        )}

        {/* Portefeuille */}
        {isHome && (
        <section id="inventor-money" className="-mx-4 sm:mx-0 px-4 sm:px-6 pt-5 pb-14 bg-indigo-900 text-white sm:rounded-3xl">
          <p className="text-sm text-indigo-100/80">Bonjour {currentUser.fullName.split(' ')[0]}</p>

          <div className="mt-3 flex items-end justify-between gap-4">
            <div>
              <p className="font-display text-4xl sm:text-5xl font-semibold leading-none">{fcfa(toReceive)}</p>
              <p className="mt-1 text-sm text-indigo-100/80">à recevoir</p>
            </div>
            {received > 0 && (
              <p className="text-sm text-indigo-100/80 text-right">
                Déjà reçu
                <br />
                <strong className="font-mono font-semibold text-white">{fcfa(received)}</strong>
              </p>
            )}
          </div>

          {/* Code en cours, comme un billet à présenter */}
          {awaitingPickup && (
            <div className="mt-5 p-4 bg-white text-slate-900 rounded-2xl flex items-center gap-4">
              <span className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <Landmark className="w-6 h-6" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs text-slate-500">Votre code de dépôt</span>
                <span className="block font-mono text-2xl font-semibold select-all">{awaitingPickup.depositCode}</span>
                <span className="block text-xs text-slate-500 truncate">{awaitingPickup.commissariatName}</span>
              </span>
            </div>
          )}
        </section>
        )}

        {/* Raccourcis */}
        {isHome && (
        <section className="-mt-12 grid grid-cols-4 gap-2 p-4 bg-white border border-slate-200 rounded-3xl">
          {[
            { icon: Camera, label: 'Trouvé', tone: 'bg-emerald-100 text-emerald-700', onClick: () => setActiveSection('declare-found') },
            { icon: HandHeart, label: 'Demandes', tone: 'bg-amber-100 text-amber-700', badge: pending.length, onClick: () => setActiveSection('inventor-requests') },
            { icon: Landmark, label: 'En cours', tone: 'bg-indigo-100 text-indigo-700', badge: inProgress.length, onClick: () => scrollTo('inventor-progress') },
            { icon: Coins, label: 'Argent', tone: 'bg-slate-100 text-slate-700', onClick: () => setActiveSection('inventor-wallet') },
          ].map(({ icon: Icon, label, tone, badge, onClick }) => (
            <button
              key={label}
              type="button"
              onClick={onClick}
              className="flex flex-col items-center gap-2 py-2 rounded-2xl hover:bg-slate-50 cursor-pointer"
            >
              <span className={`relative w-14 h-14 rounded-2xl flex items-center justify-center ${tone}`}>
                <Icon className="w-6 h-6" aria-hidden="true" />
                {!!badge && badge > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-rose-600 text-white text-xs font-semibold flex items-center justify-center">
                    {badge}
                  </span>
                )}
              </span>
              <span className="text-xs font-medium text-slate-700">{label}</span>
            </button>
          ))}
        </section>
        )}

        {/* Demandes en attente */}
        {isRequests && pending.length > 0 && (
          <section id="inventor-demandes" className="space-y-3 scroll-mt-20">
            <h2 className="text-lg font-semibold text-slate-900">Quelqu'un réclame une pièce</h2>
            {pending.map(d => {
              const piece = foundDeclarations.find(f => f.id === d.foundDecId);
              const sameName = piece ? piece.ownerName.trim().toLowerCase() === d.ownerName.trim().toLowerCase() : false;
              return (
                <div key={d.id} className="p-5 bg-white border-2 border-amber-200 rounded-3xl space-y-4">
                  <div className="flex items-center gap-4">
                    <span className="w-14 h-14 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center text-lg font-semibold shrink-0" aria-hidden="true">
                      {d.ownerName.split(' ').slice(0, 2).map(part => part[0]).join('')}
                    </span>
                    <div className="min-w-0">
                      <p className="text-lg font-semibold text-slate-900 leading-snug">{d.ownerName}</p>
                      <p className="text-sm text-slate-600">{d.docName}</p>
                    </div>
                  </div>

                  {/* Comparaison : la pièce trouvée face à ce que la personne déclare */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-4 bg-slate-50 rounded-2xl">
                      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Votre pièce</p>
                      {piece?.photoUrl ? (
                        <button
                          type="button"
                          onClick={() => setZoomPhoto(piece.photoUrl!)}
                          className="mt-2 block w-full cursor-pointer"
                          aria-label="Agrandir la photo"
                        >
                          <img src={piece.photoUrl} alt="" className="w-full h-28 object-cover rounded-xl" />
                        </button>
                      ) : (
                        <span className="mt-2 flex w-full h-28 rounded-xl bg-slate-100 text-slate-400 items-center justify-center">
                          <ImageOff className="w-7 h-7" aria-hidden="true" />
                        </span>
                      )}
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
                        <div className="flex gap-2">
                          <dt className="text-slate-500 shrink-0">Tél.</dt>
                          <dd className="font-mono text-slate-900">{d.loserPhone}</dd>
                        </div>
                      </dl>
                    </div>
                  </div>

                  <p className="text-center text-lg font-semibold text-slate-900">Est-ce bien sa pièce ?</p>

                  <div className="grid grid-cols-2 gap-3">
                    <Button variant="success" size="lg" onClick={() => answerDemande(d.id, true)}>
                      <Check className="w-5 h-5" aria-hidden="true" />
                      Oui
                    </Button>
                    <Button variant="secondary" size="lg" onClick={() => answerDemande(d.id, false)}>
                      <X className="w-5 h-5" aria-hidden="true" />
                      Non
                    </Button>
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {/* Dossiers en cours */}
        {isHome && inProgress.length > 0 && (
          <section id="inventor-progress" className="space-y-3 scroll-mt-20">
            <h2 className="text-lg font-semibold text-slate-900">En cours</h2>
            {inProgress.map(d => {
              const step = stepOf(d);
              const { share } = rewardFor(d);
              return (
                <div key={d.id} className="p-5 bg-white border border-slate-200 rounded-3xl space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-lg font-semibold text-slate-900 leading-snug">{d.docName}</p>
                      <p className="text-sm text-slate-600">{d.ownerName}</p>
                    </div>
                    <p className="font-mono text-lg font-semibold text-emerald-800 shrink-0">{fcfa(share)}</p>
                  </div>

                  <StepTrack step={step} />

                  {step === 1 && (
                    <div className="flex items-center gap-3 p-4 bg-slate-50 rounded-2xl">
                      <Hourglass className="w-6 h-6 text-slate-500 shrink-0" aria-hidden="true" />
                      <p className="text-slate-700">Le propriétaire doit payer.</p>
                      <button
                        type="button"
                        onClick={() => markOwnerPaid(d.id)}
                        className="ml-auto text-xs text-slate-500 underline underline-offset-2 cursor-pointer shrink-0"
                      >
                        Démo
                      </button>
                    </div>
                  )}

                  {step === 2 && (
                    <>
                      <p className="text-slate-700">L'argent est bloqué. Apportez la pièce au commissariat.</p>

                      {d.depositDeadlineDay && (
                        <p className="flex items-center gap-2 text-sm text-slate-600">
                          <Hourglass className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                          À déposer avant {d.depositDeadlineDay}
                        </p>
                      )}

                      {d.plannedDepositDate ? (
                        <div className="p-4 bg-emerald-50 rounded-2xl">
                          <p className="text-sm text-emerald-800">Vous avez annoncé</p>
                          <p className="mt-0.5 text-lg font-semibold text-slate-900">
                            {appointmentLabel(d.plannedDepositDay, d.plannedDepositDetail, d.plannedDepositTime)}
                          </p>
                          <p className="text-sm text-slate-600">{d.plannedDepositStation}</p>
                          <button
                            type="button"
                            onClick={() => openPlan(d)}
                            className="mt-2 min-h-11 text-sm font-medium text-indigo-700 underline underline-offset-2 cursor-pointer"
                          >
                            Changer le rendez-vous
                          </button>
                        </div>
                      ) : (
                        <Button size="lg" className="w-full" onClick={() => openPlan(d)}>
                          <CalendarClock className="w-5 h-5" aria-hidden="true" />
                          Quand irez-vous déposer ?
                        </Button>
                      )}

                      {d.inventeurCode && (
                        <div className="p-4 bg-slate-50 rounded-2xl space-y-3">
                          <div>
                            <p className="text-sm text-slate-500">Votre code de dépôt</p>
                            <p className="font-mono text-2xl font-semibold text-slate-900 select-all">{d.inventeurCode}</p>
                          </div>
                          <RetrievalQr
                            code={d.inventeurCode}
                            station={d.plannedDepositStation || d.commissariatName}
                            label="Montrer le QR à l'agent"
                          />
                        </div>
                      )}

                      <Button
                        variant={d.plannedDepositDate ? 'success' : 'secondary'}
                        size="lg"
                        className="w-full"
                        onClick={() => {
                          setDepositFor(d);
                          setChosenCommissariat(null);
                          setReceipt(null);
                        }}
                      >
                        <Landmark className="w-5 h-5" aria-hidden="true" />
                        J'ai déposé la pièce
                      </Button>
                    </>
                  )}

                  {step === 3 && (
                    <div className="p-4 bg-emerald-50 rounded-2xl">
                      <p className="text-slate-700">Déposée à {d.commissariatName}.</p>
                      <p className="mt-2 text-sm text-slate-600">Votre code</p>
                      <p className="font-mono text-2xl font-semibold text-slate-900 select-all">{d.depositCode}</p>
                      <button
                        type="button"
                        onClick={() => simulateRelease(d)}
                        className="mt-2 text-xs text-slate-500 underline underline-offset-2 cursor-pointer"
                      >
                        Démo : le propriétaire a retiré
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        )}

        {/* Mouvements */}
        {isWallet && movements.length > 0 && (
          <section id="inventor-moves" className="scroll-mt-20">
            <h2 className="text-lg font-semibold text-slate-900">Mes mouvements</h2>
            <ul className="mt-3 bg-white border border-slate-200 rounded-3xl divide-y divide-slate-100">
              {movements.map(m => (
                <li key={m.id} className="flex items-center gap-3 p-4">
                  <span
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                      m.kind === 'in' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {m.kind === 'in' ? <Check className="w-5 h-5" aria-hidden="true" /> : <Banknote className="w-5 h-5" aria-hidden="true" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-slate-900 truncate">{m.label}</span>
                    <span className="block text-xs text-slate-500">{m.date}</span>
                  </span>
                  <span className="text-right shrink-0">
                    <span className={`block font-mono text-lg font-semibold ${m.kind === 'in' ? 'text-emerald-700' : 'text-slate-900'}`}>
                      {m.kind === 'in' ? '+' : '−'}
                      {fcfa(m.amount)}
                    </span>
                    {m.demande && !m.demande.inventeurTestimonial && (
                      <button
                        type="button"
                        onClick={() => setReviewFor(m.demande!)}
                        className="text-xs text-slate-500 hover:text-slate-900 underline underline-offset-2 cursor-pointer"
                      >
                        Donner mon avis
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Mes annonces */}
        {isHome && myDeclarations.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-slate-900">Mes pièces déclarées</h2>
            <ul className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {myDeclarations.map(dec => {
                const Icon = docIcon(dec.documentTypeId);
                return (
                  <li key={dec.id} className="p-4 bg-white border border-slate-200 rounded-2xl">
                    {dec.photoUrl ? (
                      <img src={dec.photoUrl} alt="" className="w-full h-24 object-cover rounded-xl" />
                    ) : (
                      <span className="w-full h-24 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center">
                        <Icon className="w-8 h-8" aria-hidden="true" />
                      </span>
                    )}
                    <p className="mt-2 text-sm font-medium text-slate-900 truncate">{SHORT_DOC_NAMES[dec.documentTypeId] ?? dec.documentTypeId}</p>
                    <p className="text-xs text-slate-500 truncate">{dec.ownerName}</p>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {isRequests && pending.length === 0 && (
          <p className="p-8 text-center text-slate-600 bg-white border border-slate-200 rounded-3xl">
            Personne ne réclame vos pièces pour le moment.
          </p>
        )}

        {isWallet && movements.length === 0 && (
          <p className="p-8 text-center text-slate-600 bg-white border border-slate-200 rounded-3xl">
            Vous n'avez pas encore reçu de récompense.
          </p>
        )}

        {isHome && inProgress.length === 0 && myDeclarations.length === 0 && (
          <p className="p-8 text-center text-slate-600 bg-white border border-slate-200 rounded-3xl">
            Vous n'avez encore rien déclaré.
          </p>
        )}
      </div>

      {/* Dépôt au commissariat */}
      {/* Rendez-vous de dépôt */}
      <AnimatePresence>
        {planFor && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4" onClick={() => setPlanFor(null)}>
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
                <h2 id="plan-title" className="text-xl font-semibold text-slate-900">Quand irez-vous déposer ?</h2>
                <button type="button" onClick={() => setPlanFor(null)} className="p-2 -mr-2 text-slate-500 hover:text-slate-900 cursor-pointer" aria-label="Fermer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-6">
                {/* Le poste */}
                <div>
                  <p className="text-sm font-medium text-slate-800">Quel commissariat ?</p>
                  <ul className="mt-2 space-y-2">
                    {COMMISSARIATS.slice(0, 4).map(c => {
                      const active = planStation?.id === c.id;
                      return (
                        <li key={c.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setPlanStation(c);
                              setPlanError('');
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
                </div>

                {/* Le jour */}
                <div>
                  <p className="text-sm font-medium text-slate-800">Quel jour ?</p>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {depositDays().map(day => {
                      const active = planDate === day.date;
                      return (
                        <button
                          key={day.date}
                          type="button"
                          onClick={() => {
                            setPlanDate(day.date);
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

                {/* L'heure */}
                <div>
                  <p className="text-sm font-medium text-slate-800">À quelle heure ?</p>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {DEPOSIT_TIMES.map(time => {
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
                            active ? 'border-indigo-600 bg-indigo-50 text-indigo-800 font-semibold' : 'border-slate-200 text-slate-700 hover:border-indigo-300'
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
                <Button size="lg" className="w-full" onClick={confirmPlan} id="plan-confirm-btn">
                  <Check className="w-5 h-5" aria-hidden="true" />
                  Confirmer le rendez-vous
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {depositFor && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4" onClick={() => setDepositFor(null)}>
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="deposit-title"
              initial={{ opacity: 0, y: 32 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 32 }}
              onClick={e => e.stopPropagation()}
              className="w-full sm:max-w-md max-h-[92vh] flex flex-col bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden"
            >
              <div className="flex items-start justify-between gap-4 p-5 border-b border-slate-200">
                <h2 id="deposit-title" className="text-xl font-semibold text-slate-900">
                  {chosenCommissariat ? 'Photo du reçu' : 'Quel commissariat ?'}
                </h2>
                <button type="button" onClick={() => setDepositFor(null)} className="p-2 -mr-2 text-slate-500 hover:text-slate-900 cursor-pointer" aria-label="Fermer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-3">
                {chosenCommissariat ? (
                  <>
                    <p className="flex items-center gap-2 text-slate-700">
                      <Landmark className="w-5 h-5 text-slate-500 shrink-0" aria-hidden="true" />
                      {chosenCommissariat.name}
                    </p>
                    <PhotoSlot id="deposit-receipt" label="Reçu du commissariat" preview={receipt} onChange={setReceipt} />
                    <p className="text-sm text-slate-600">Photographiez le papier remis par l'agent.</p>
                  </>
                ) : (
                  <>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-4 flex items-center text-slate-400 pointer-events-none">
                        <Search className="w-5 h-5" aria-hidden="true" />
                      </span>
                      <label htmlFor="commissariat-search" className="sr-only">
                        Chercher un commissariat
                      </label>
                      <input
                        id="commissariat-search"
                        value={commissariatQuery}
                        onChange={e => setCommissariatQuery(e.target.value)}
                        placeholder="Cocody, Plateau…"
                        className={`${inputClass()} pl-12`}
                      />
                    </div>

                    <ul className="space-y-2">
                      {filteredCommissariats.map(c => (
                        <li key={c.id}>
                          <button
                            type="button"
                            onClick={() => setChosenCommissariat(c)}
                            className="w-full flex items-center gap-3 p-4 min-h-16 rounded-2xl border border-slate-200 text-left hover:border-emerald-300 hover:bg-emerald-50/40 cursor-pointer transition-colors"
                          >
                            <Landmark className="w-5 h-5 text-slate-500 shrink-0" aria-hidden="true" />
                            <span className="min-w-0">
                              <span className="block font-medium text-slate-900 truncate">{c.name}</span>
                              <span className="block text-sm text-slate-500 truncate">{c.address}</span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>

              {chosenCommissariat && (
                <div className="p-4 border-t border-slate-200 pb-[max(1rem,env(safe-area-inset-bottom))] flex gap-3">
                  <Button variant="ghost" size="lg" className="px-3" onClick={() => setChosenCommissariat(null)} aria-label="Retour">
                    <ArrowRight className="w-5 h-5 rotate-180" aria-hidden="true" />
                  </Button>
                  <Button variant="success" size="lg" className="flex-1" disabled={!receipt} onClick={confirmDeposit}>
                    <Check className="w-5 h-5" aria-hidden="true" />
                    Valider
                  </Button>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Photo en grand */}
      <AnimatePresence>
        {zoomPhoto && (
          <div className="fixed inset-0 z-50 bg-slate-900/90 flex items-center justify-center p-4" onClick={() => setZoomPhoto(null)}>
            <motion.img
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              src={zoomPhoto}
              alt="Pièce trouvée"
              className="max-h-[85vh] max-w-full rounded-2xl"
            />
            <button
              type="button"
              onClick={() => setZoomPhoto(null)}
              className="absolute top-4 right-4 p-3 text-white/80 hover:text-white cursor-pointer"
              aria-label="Fermer"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
        )}
      </AnimatePresence>

      {/* Avis */}
      <AnimatePresence>
        {reviewFor && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4" onClick={() => setReviewFor(null)}>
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
                <button type="button" onClick={() => setReviewFor(null)} className="p-2 -mr-2 text-slate-500 hover:text-slate-900 cursor-pointer" aria-label="Fermer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mt-4">
                <TestimonialForm
                  demande={reviewFor}
                  role="INVENTEUR"
                  onAddTestimonial={t => {
                    onAddTestimonial(t);
                    setReviewFor(null);
                  }}
                  setDemandes={setDemandes}
                  fullName={currentUser.fullName}
                />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
