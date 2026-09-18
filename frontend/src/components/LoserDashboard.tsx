import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  X,
  Coins,
  Landmark,
  Search,
  FileText,
  Hourglass,
  Star,
  Phone,
  MapPin,
} from 'lucide-react';
import { Demande, DeclarationPerte, User, Testimonial } from '../types';
import { DOCUMENT_CONFIGS, getDocumentPricing } from '../data';
import Button from './ui/Button';
import { Field, inputClass, SHORT_DOC_NAMES, docIcon } from './declaration/formKit';
import { WITHDRAW_METHODS, methodName, WithdrawMethod } from './inventor/withdrawals';
import { appointmentLabel, depositDeadline } from './inventor/depositSlots';
import TestimonialForm from './TestimonialForm';
import RetrievalQr from './ui/RetrievalQr';

export type LoserView = 'home' | 'matches' | 'payments' | 'pay';

interface LoserDashboardProps {
  view?: LoserView;
  onBack?: () => void;
  /** Dossier en cours de paiement */
  payingDemandeId?: string | null;
  onStartPayment?: (demandeId: string) => void;
  currentUser: User;
  lossDeclarations: DeclarationPerte[];
  demandes: Demande[];
  setDemandes: React.Dispatch<React.SetStateAction<Demande[]>>;
  setActiveSection: (section: string) => void;
  onAddTestimonial: (testimonial: Omit<Testimonial, 'id' | 'date'>) => void;
}

const fcfa = (n: number) => `${n.toLocaleString('fr-FR')} F`;

/** Montant que le propriétaire doit consigner pour ce dossier. */
const rewardFor = (demande: Demande) => {
  const config = DOCUMENT_CONFIGS.find(
    c => demande.docName.toLowerCase().includes(c.id) || c.name.toLowerCase().includes(demande.docName.toLowerCase())
  );
  return getDocumentPricing(config?.id || demande.docName).rewardAmount;
};

/** Étape du dossier, de la correspondance à la récupération. */
const stepOf = (d: Demande) => (d.isReleased ? 4 : d.isDeposited ? 3 : d.isPaid ? 2 : 1);

const STEP_ICONS = [Search, Coins, Landmark, Check];
const STEP_LABELS = ['Retrouvée', 'Payée', 'Au commissariat', 'Récupérée'];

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

export default function LoserDashboard({
  view = 'home',
  onBack,
  payingDemandeId,
  onStartPayment,
  currentUser,
  lossDeclarations,
  demandes,
  setDemandes,
  setActiveSection,
  onAddTestimonial,
}: LoserDashboardProps) {
  const isHome = view === 'home';
  const isMatches = view === 'matches';
  const isPayments = view === 'payments';
  const isPay = view === 'pay';

  const [reviewFor, setReviewFor] = useState<Demande | null>(null);

  // Paiement de la récompense
  const [method, setMethod] = useState<WithdrawMethod>('wave');
  const [phone, setPhone] = useState(currentUser.phone ?? '');
  const [payError, setPayError] = useState('');
  const [isPaying, setIsPaying] = useState(false);
  const [payDone, setPayDone] = useState(false);

  const myDeclarations = lossDeclarations.filter(d => d.userId === currentUser.id || d.userId === 'user-perdant-1');
  const myDemandes = demandes.filter(
    d =>
      d.loserPhone === currentUser.phone ||
      myDeclarations.some(ld => ld.ownerName.toLowerCase() === d.ownerName.toLowerCase()) ||
      d.id === 'demande-1' ||
      d.id === 'demande-2'
  );

  const matches = myDemandes.filter(d => !d.isConfirmedByLoser && !d.isReleased);
  const inProgress = myDemandes.filter(d => d.isConfirmedByLoser && !d.isReleased);
  const done = myDemandes.filter(d => d.isReleased);
  const paidDemandes = myDemandes.filter(d => d.isPaid);

  const toPay = inProgress.filter(d => !d.isPaid).reduce((sum, d) => sum + rewardFor(d), 0);
  const totalPaid = paidDemandes.reduce((sum, d) => sum + rewardFor(d), 0);
  const readyForPickup = inProgress.find(d => d.isDeposited && (d.perdantCode || d.retrievalCode));

  const payingDemande = myDemandes.find(d => d.id === payingDemandeId) ?? null;

  const confirmOwnership = (id: string, confirmed: boolean) =>
    setDemandes(prev => prev.map(d => (d.id === id ? { ...d, isConfirmedByLoser: confirmed, status: confirmed ? 'accepted' : 'declined' } : d)));

  const submitPayment = () => {
    if (!payingDemande) return;
    if (phone.replace(/\D/g, '').length < 8) {
      setPayError('Numéro incomplet.');
      document.getElementById('pay-phone')?.focus();
      return;
    }
    setPayError('');
    setIsPaying(true);
    setTimeout(() => {
      const limit = depositDeadline();
      setDemandes(prev =>
        prev.map(d =>
          d.id === payingDemande.id
            ? { ...d, isPaid: true, depositDeadlineDate: limit.date, depositDeadlineDay: limit.day }
            : d
        )
      );
      setIsPaying(false);
      setPayDone(true);
    }, 1600);
  };

  return (
    <div className="bg-slate-50 min-h-[calc(100vh-4rem)] py-5 sm:py-8" id="loser-dashboard-container">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-6">
        {/* Retour sur les sous-pages */}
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
              {isMatches ? 'Pièces retrouvées' : isPayments ? 'Mes paiements' : 'Payer la récompense'}
            </h1>
          </header>
        )}

        {/* Bandeau d'accueil */}
        {isHome && (
          <section className="-mx-4 sm:mx-0 px-4 sm:px-6 pt-5 pb-14 bg-indigo-900 text-white sm:rounded-3xl">
            <p className="text-sm text-indigo-100/80">Bonjour {currentUser.fullName.split(' ')[0]}</p>

            <div className="mt-3 flex items-end justify-between gap-4">
              <div>
                <p className="font-display text-4xl sm:text-5xl font-semibold leading-none">{myDemandes.length}</p>
                <p className="mt-1 text-sm text-indigo-100/80">
                  {myDemandes.length > 1 ? 'pièces retrouvées' : 'pièce retrouvée'}
                </p>
              </div>
              {toPay > 0 && (
                <p className="text-sm text-indigo-100/80 text-right">
                  À payer
                  <br />
                  <strong className="font-mono font-semibold text-white">{fcfa(toPay)}</strong>
                </p>
              )}
            </div>

            {/* Le code à présenter au commissariat */}
            {readyForPickup && (
              <div className="mt-5 p-4 bg-white text-slate-900 rounded-2xl space-y-4">
                <div className="flex items-center gap-4">
                  <span className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                    <Landmark className="w-6 h-6" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs text-slate-500">Votre code de retrait</span>
                    <span className="block font-mono text-2xl font-semibold select-all">
                      {readyForPickup.perdantCode || readyForPickup.retrievalCode}
                    </span>
                    <span className="block text-xs text-slate-500 truncate">{readyForPickup.commissariatName}</span>
                  </span>
                </div>

                <RetrievalQr
                  code={readyForPickup.perdantCode || readyForPickup.retrievalCode || ''}
                  station={readyForPickup.commissariatName}
                />
              </div>
            )}
          </section>
        )}

        {/* Raccourcis */}
        {isHome && (
          <section className="-mt-12 grid grid-cols-4 gap-2 p-4 bg-white border border-slate-200 rounded-3xl">
            {[
              { icon: FileText, label: 'Perdu', tone: 'bg-accent-100 text-accent-700', onClick: () => setActiveSection('declare-lost') },
              { icon: Search, label: 'Retrouvées', tone: 'bg-amber-100 text-amber-700', badge: matches.length, onClick: () => setActiveSection('perdant-matches') },
              { icon: Landmark, label: 'En cours', tone: 'bg-indigo-100 text-indigo-700', badge: inProgress.length, onClick: () => document.getElementById('perdant-progress')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) },
              { icon: Coins, label: 'Paiements', tone: 'bg-slate-100 text-slate-700', onClick: () => setActiveSection('perdant-payments') },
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

        {/* Pièces retrouvées à confirmer */}
        {isMatches && (
          <section className="space-y-3">
            {matches.map(d => (
              <div key={d.id} className="p-5 bg-white border-2 border-amber-200 rounded-3xl space-y-4">
                <div>
                  <p className="text-lg font-semibold text-slate-900 leading-snug">{d.docName}</p>
                  <p className="text-sm text-slate-600">au nom de {d.ownerName}</p>
                </div>

                <dl className="p-4 bg-slate-50 rounded-2xl space-y-1.5 text-sm">
                  <div className="flex gap-2">
                    <dt className="text-slate-500 shrink-0">Trouvée à</dt>
                    <dd className="text-slate-900">{d.lostPlace}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="text-slate-500 shrink-0">Le</dt>
                    <dd className="text-slate-900">{d.lostDate}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="text-slate-500 shrink-0">Récompense</dt>
                    <dd className="font-mono font-semibold text-slate-900">{fcfa(rewardFor(d))}</dd>
                  </div>
                </dl>

                <p className="text-center text-lg font-semibold text-slate-900">Est-ce votre pièce ?</p>

                <div className="grid grid-cols-2 gap-3">
                  <Button variant="success" size="lg" onClick={() => confirmOwnership(d.id, true)}>
                    <Check className="w-5 h-5" aria-hidden="true" />
                    Oui
                  </Button>
                  <Button variant="secondary" size="lg" onClick={() => confirmOwnership(d.id, false)}>
                    <X className="w-5 h-5" aria-hidden="true" />
                    Non
                  </Button>
                </div>
              </div>
            ))}

            {matches.length === 0 && (
              <p className="p-8 text-center text-slate-600 bg-white border border-slate-200 rounded-3xl">
                Aucune pièce retrouvée pour le moment. Nous cherchons toujours.
              </p>
            )}
          </section>
        )}

        {/* Dossiers en cours */}
        {isHome && inProgress.length > 0 && (
          <section id="perdant-progress" className="space-y-3 scroll-mt-20">
            <h2 className="text-lg font-semibold text-slate-900">En cours</h2>
            {inProgress.map(d => {
              const step = stepOf(d);
              const amount = rewardFor(d);
              return (
                <div key={d.id} className="p-5 bg-white border border-slate-200 rounded-3xl space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-lg font-semibold text-slate-900 leading-snug">{d.docName}</p>
                      <p className="text-sm text-slate-600">{d.ownerName}</p>
                    </div>
                    <p className="font-mono text-lg font-semibold text-slate-900 shrink-0">{fcfa(amount)}</p>
                  </div>

                  <StepTrack step={step} />

                  {step === 1 && (
                    <>
                      <p className="text-slate-700">Payez la récompense. L'argent reste bloqué jusqu'à la remise.</p>
                      <Button variant="success" size="lg" className="w-full" onClick={() => onStartPayment?.(d.id)}>
                        <Coins className="w-5 h-5" aria-hidden="true" />
                        Payer {fcfa(amount)}
                      </Button>
                    </>
                  )}

                  {step === 2 && (
                    <div className="p-4 bg-slate-50 rounded-2xl space-y-3">
                      {d.plannedDepositDate ? (
                        <>
                          <p className="text-sm text-slate-500">Dépôt annoncé</p>
                          <p className="text-lg font-semibold text-slate-900 leading-snug">
                            {appointmentLabel(d.plannedDepositDay, d.plannedDepositDetail, d.plannedDepositTime)}
                          </p>
                          <p className="flex items-start gap-2 text-slate-700">
                            <Landmark className="w-5 h-5 mt-0.5 text-slate-500 shrink-0" aria-hidden="true" />
                            {d.plannedDepositStation || d.commissariatName}
                          </p>
                        </>
                      ) : (
                        <p className="flex items-center gap-3 text-slate-700">
                          <Hourglass className="w-6 h-6 text-slate-500 shrink-0" aria-hidden="true" />
                          La personne doit encore annoncer quand elle déposera la pièce.
                        </p>
                      )}

                      {d.depositDeadlineDay && (
                        <p className="text-sm text-slate-600">Au plus tard {d.depositDeadlineDay}.</p>
                      )}
                    </div>
                  )}

                  {step === 3 && (
                    <div className="p-4 bg-emerald-50 rounded-2xl space-y-3">
                      <p className="text-slate-700">Allez la chercher avec ce code :</p>
                      <p className="font-mono text-2xl font-semibold text-slate-900 select-all">
                        {d.perdantCode || d.retrievalCode}
                      </p>

                      <RetrievalQr
                        code={d.perdantCode || d.retrievalCode || ''}
                        station={d.commissariatName}
                      />

                      <p className="flex items-start gap-2 text-sm text-slate-700">
                        <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-slate-500" aria-hidden="true" />
                        {d.commissariatName}
                        {d.commissariatAddress ? ` · ${d.commissariatAddress}` : ''}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        )}

        {/* Paiements */}
        {isPayments && (
          <section>
            {paidDemandes.length > 0 ? (
              <>
                <p className="p-4 bg-white border border-slate-200 rounded-2xl text-slate-700">
                  Total payé : <strong className="font-mono font-semibold text-slate-900">{fcfa(totalPaid)}</strong>
                </p>
                <ul className="mt-3 bg-white border border-slate-200 rounded-3xl divide-y divide-slate-100">
                  {paidDemandes.map(d => (
                    <li key={d.id} className="flex items-center gap-3 p-4">
                      <span className="w-10 h-10 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                        <Coins className="w-5 h-5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium text-slate-900 truncate">{d.docName}</span>
                        <span className="block text-xs text-slate-500">
                          {d.isReleased ? `Récupérée ${d.releasedAt ?? ''}` : 'En attente de retrait'}
                        </span>
                      </span>
                      <span className="font-mono text-lg font-semibold text-slate-900 shrink-0">−{fcfa(rewardFor(d))}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="p-8 text-center text-slate-600 bg-white border border-slate-200 rounded-3xl">
                Vous n'avez encore rien payé.
              </p>
            )}
          </section>
        )}

        {/* Paiement de la récompense */}
        {isPay && payingDemande && (
          payDone ? (
            <section className="p-6 bg-white border border-slate-200 rounded-3xl text-center">
              <span className="mx-auto w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <Check className="w-7 h-7" aria-hidden="true" />
              </span>
              <p className="mt-4 font-display text-3xl font-semibold text-slate-900">{fcfa(rewardFor(payingDemande))}</p>
              <p className="mt-2 text-slate-700">
                Argent bloqué par KLATA.
                <br />
                Il ne partira qu'après la remise de votre pièce.
              </p>
              <Button
                size="lg"
                className="mt-6 w-full"
                onClick={() => {
                  setPayDone(false);
                  setActiveSection('loser-dashboard');
                }}
              >
                Terminer
              </Button>
            </section>
          ) : (
            <section className="p-5 sm:p-6 bg-white border border-slate-200 rounded-3xl space-y-5">
              <div className="p-4 bg-slate-50 rounded-2xl text-center">
                <p className="text-sm text-slate-600">{payingDemande.docName}</p>
                <p className="font-display text-4xl font-semibold text-slate-900">{fcfa(rewardFor(payingDemande))}</p>
              </div>

              <fieldset>
                <legend className="text-sm font-medium text-slate-800 mb-2">Payer avec</legend>
                <div className="grid grid-cols-3 gap-2">
                  {WITHDRAW_METHODS.map(m => (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={method === m.id}
                      onClick={() => setMethod(m.id)}
                      className={`flex flex-col items-center gap-2 p-3 min-h-24 rounded-2xl border cursor-pointer transition-colors ${
                        method === m.id ? 'border-emerald-600 bg-emerald-50' : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <img src={m.logo} alt="" referrerPolicy="no-referrer" className="w-10 h-10 rounded-xl object-cover" />
                      <span className="text-xs font-medium text-slate-700 text-center leading-tight">{m.name}</span>
                    </button>
                  ))}
                </div>
              </fieldset>

              <Field id="pay-phone" label="Numéro à débiter" required error={payError} hint={`Vous recevrez une demande ${methodName(method)}.`}>
                <input
                  id="pay-phone"
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={e => {
                    setPhone(e.target.value);
                    setPayError('');
                  }}
                  placeholder="07 45 21 11 89"
                  className={`${inputClass(!!payError)} font-mono`}
                />
              </Field>

              <Button variant="success" size="lg" className="w-full" disabled={isPaying} onClick={submitPayment}>
                {isPaying ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" aria-hidden="true" />
                    Paiement…
                  </>
                ) : (
                  <>
                    <Coins className="w-5 h-5" aria-hidden="true" />
                    Payer {fcfa(rewardFor(payingDemande))}
                  </>
                )}
              </Button>
            </section>
          )
        )}

        {/* Dossiers terminés */}
        {isHome && done.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-slate-900">Récupérées</h2>
            {done.map(d => (
              <div key={d.id} className="p-5 bg-white border border-emerald-200 rounded-3xl">
                <div className="flex items-center gap-4">
                  <span className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <Check className="w-6 h-6" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900 truncate">{d.docName}</p>
                    <p className="text-sm text-slate-600">{d.releasedAt ?? 'Récupérée'}</p>
                  </div>
                </div>
                {!d.loserTestimonial && (
                  <Button variant="secondary" className="mt-4 w-full" onClick={() => setReviewFor(d)}>
                    <Star className="w-4 h-4" aria-hidden="true" />
                    Donner mon avis
                  </Button>
                )}
              </div>
            ))}
          </section>
        )}

        {/* Mes déclarations */}
        {isHome && myDeclarations.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-slate-900">Mes déclarations</h2>
            <ul className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {myDeclarations.map(dec => {
                const Icon = docIcon(dec.documentTypeId);
                return (
                  <li key={dec.id} className="p-4 bg-white border border-slate-200 rounded-2xl">
                    <span className="w-full h-20 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center">
                      <Icon className="w-8 h-8" aria-hidden="true" />
                    </span>
                    <p className="mt-2 text-sm font-medium text-slate-900 truncate">
                      {SHORT_DOC_NAMES[dec.documentTypeId] ?? dec.documentTypeId}
                    </p>
                    <p className="text-xs text-slate-500">{dec.status}</p>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {isHome && myDemandes.length === 0 && myDeclarations.length === 0 && (
          <div className="p-8 text-center bg-white border border-slate-200 rounded-3xl">
            <p className="text-slate-700">Vous n'avez encore rien déclaré.</p>
            <Button className="mt-4" onClick={() => setActiveSection('declare-lost')}>
              Déclarer une perte
            </Button>
          </div>
        )}

        {/* Aide */}
        {isHome && (
          <p className="flex items-center justify-center gap-2 text-sm text-slate-500">
            <Phone className="w-4 h-4" aria-hidden="true" />
            Un souci ? Appelez le commissariat le plus proche.
          </p>
        )}
      </div>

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
                  role="PROPRIÉTAIRE"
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
