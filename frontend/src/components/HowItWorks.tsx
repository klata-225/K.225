import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Search, CreditCard, KeyRound, BadgeCheck, FilePlus, BellRing, Landmark, Wallet } from 'lucide-react';
import SectionHeader from './ui/SectionHeader';
import Reveal from './ui/Reveal';

type RoleTab = 'PERDANT' | 'INVENTEUR';

const STEPS: Record<RoleTab, { icon: React.ElementType; title: string; desc: string }[]> = {
  PERDANT: [
    {
      icon: Search,
      title: 'Cherchez ou déclarez',
      desc: "Recherchez le nom inscrit sur la pièce. Pas encore signalée ? Déclarez la perte gratuitement, vous serez alerté dès qu'elle apparaît.",
    },
    {
      icon: CreditCard,
      title: 'Consignez la récompense',
      desc: "Payez par Mobile Money (Wave, Orange Money, MTN MoMo). L'argent reste bloqué par KLATA.",
    },
    {
      icon: KeyRound,
      title: 'Recevez votre code de retrait',
      desc: "Dès que la pièce est déposée au commissariat, vous recevez l'adresse et votre code. Vous avez 48 h pour y aller.",
    },
    {
      icon: BadgeCheck,
      title: 'Récupérez votre pièce',
      desc: "L'officier vérifie la pièce et votre code, puis valide la restitution. La récompense est alors versée à l'inventeur.",
    },
  ],
  INVENTEUR: [
    {
      icon: FilePlus,
      title: 'Déclarez la découverte',
      desc: "Nom visible, type de pièce et lieu. L'activation coûte 100 FCFA, même pour un lot de plusieurs pièces.",
    },
    {
      icon: BellRing,
      title: 'Soyez notifié',
      desc: 'Vous êtes prévenu quand le propriétaire réclame la pièce et consigne la récompense.',
    },
    {
      icon: Landmark,
      title: 'Déposez au commissariat',
      desc: "Remettez la pièce à l'officier de garde d'un commissariat partenaire et photographiez le reçu de dépôt.",
    },
    {
      icon: Wallet,
      title: 'Encaissez la récompense',
      desc: 'Une fois la pièce rendue à son propriétaire, 90 % de la récompense vous est versée par Mobile Money.',
    },
  ],
};

export default function HowItWorks() {
  const [activeRole, setActiveRole] = useState<RoleTab>('PERDANT');
  const isLoser = activeRole === 'PERDANT';

  const tabClass = (role: RoleTab) =>
    `min-h-11 px-4 sm:px-6 rounded-xl text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
      activeRole === role ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
    }`;

  return (
    <section className="py-20 sm:py-24 bg-white" id="how-it-works-section">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
          <SectionHeader
            eyebrow="Comment ça marche"
            title="Quatre étapes, aucune rencontre risquée"
            description="Que vous ayez perdu ou trouvé une pièce, le parcours est simple et encadré."
          />
        </Reveal>

        <div className="mt-8 flex justify-center">
          <div className="inline-flex p-1 bg-slate-100 rounded-2xl" role="tablist" aria-label="Choisir votre situation">
            <button role="tab" aria-selected={isLoser} onClick={() => setActiveRole('PERDANT')} className={tabClass('PERDANT')} id="role-switch-perdant">
              <span className="hidden xs:inline">J'ai perdu un document</span>
              <span className="xs:hidden">J'ai perdu</span>
            </button>
            <button role="tab" aria-selected={!isLoser} onClick={() => setActiveRole('INVENTEUR')} className={tabClass('INVENTEUR')} id="role-switch-inventeur">
              <span className="hidden xs:inline">J'ai trouvé un document</span>
              <span className="xs:hidden">J'ai trouvé</span>
            </button>
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.ol
            key={activeRole}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
            className="relative mt-12 grid grid-cols-1 lg:grid-cols-4 gap-8 lg:gap-6"
            id="steps-container"
          >
            {/* Ligne de liaison entre les étapes (verticale sur mobile, horizontale sur desktop) */}
            <span className="absolute left-6 top-6 bottom-24 w-px bg-slate-200 lg:hidden" aria-hidden="true" />
            <span className="hidden lg:block absolute top-6 left-[12.5%] right-[12.5%] h-px bg-slate-200" aria-hidden="true" />

            {STEPS[activeRole].map(({ icon: Icon, title, desc }, idx) => (
              <li key={title} className="relative flex lg:flex-col lg:items-center gap-5 lg:gap-4 lg:text-center">
                <span
                  className={`relative z-10 w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ring-8 ring-white ${
                    isLoser ? 'bg-accent-50 text-accent-700' : 'bg-emerald-50 text-emerald-700'
                  }`}
                >
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </span>
                <div className="space-y-1.5 pt-1 lg:pt-0">
                  <p className="text-xs font-semibold text-slate-500">Étape {idx + 1}</p>
                  <h3 className="font-semibold text-slate-900">{title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{desc}</p>
                </div>
              </li>
            ))}
          </motion.ol>
        </AnimatePresence>
      </div>
    </section>
  );
}
