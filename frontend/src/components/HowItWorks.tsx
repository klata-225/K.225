import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Search, CreditCard, BadgeCheck, FilePlus, Landmark, Wallet, Eye, ShieldCheck } from 'lucide-react';
import SectionHeader from './ui/SectionHeader';
import Reveal from './ui/Reveal';

type Situation = 'PERTE' | 'TROUVAILLE';

/** Le parcours ne dépend pas d'un type de compte, mais de ce qui vous arrive. */
const STEPS: Record<Situation, { icon: React.ElementType; title: string; desc: string }[]> = {
  PERTE: [
    {
      icon: Search,
      title: 'Cherchez, ou déclarez',
      desc: "Tapez le nom inscrit sur la pièce. Si personne ne l'a encore rapportée, déclarez la perte : c'est gratuit, sans compte, il suffit de votre numéro.",
    },
    {
      icon: Eye,
      title: 'On vous ouvre la pièce',
      desc: "La personne qui l'a trouvée compare ce que vous déclarez avec ce qui est écrit dessus, puis vous montre un aperçu flouté et la fin du numéro, pour vérifier que c'est la vôtre.",
    },
    {
      icon: CreditCard,
      title: 'Vous reconnaissez, vous payez',
      desc: "Vous confirmez que c'est bien votre pièce, puis vous consignez la récompense par Mobile Money. L'argent reste bloqué par KLATA.",
    },
    {
      icon: BadgeCheck,
      title: 'Vous la récupérez au poste',
      desc: "Vous recevez le rendez-vous de dépôt et votre code de retrait. L'officier vérifie votre identité et vous rend la pièce.",
    },
  ],
  TROUVAILLE: [
    {
      icon: FilePlus,
      title: 'Déclarez la pièce trouvée',
      desc: "Photo recto et verso, nom inscrit dessus, lieu de la découverte. L'activation coûte 100 FCFA, même pour un portefeuille entier.",
    },
    {
      icon: ShieldCheck,
      title: 'Vérifiez qui la réclame',
      desc: "Quelqu'un demande à voir la pièce : vous comparez son nom, sa date de naissance, son récit. C'est vous qui ouvrez l'accès, ou qui refusez.",
    },
    {
      icon: Landmark,
      title: 'Annoncez votre passage et déposez',
      desc: "Une fois la récompense consignée, vous dites quel jour et à quelle heure vous passez au commissariat. L'agent ouvre votre dossier avec votre code.",
    },
    {
      icon: Wallet,
      title: 'Encaissez la récompense',
      desc: 'Quand le propriétaire repart avec sa pièce, votre récompense est créditée sur votre solde KLATA. Vous la retirez ensuite vers votre Mobile Money.',
    },
  ],
};

export default function HowItWorks() {
  const [situation, setSituation] = useState<Situation>('PERTE');
  const isLoser = situation === 'PERTE';

  const tabClass = (role: Situation) =>
    `min-h-11 px-4 sm:px-6 rounded-xl text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
      situation === role ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
    }`;

  return (
    <section className="py-20 sm:py-24 bg-white" id="how-it-works-section">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
          <SectionHeader
            eyebrow="Comment ça marche"
            title="Quatre étapes, aucune rencontre risquée"
            description="Le parcours ne dépend pas d’un type de compte, mais de ce qui vous arrive. Le même compte sert dans les deux cas."
          />
        </Reveal>

        <div className="mt-8 flex justify-center">
          <div className="inline-flex p-1 bg-slate-100 rounded-2xl" role="tablist" aria-label="Choisir votre situation">
            <button role="tab" aria-selected={isLoser} onClick={() => setSituation('PERTE')} className={tabClass('PERTE')} id="situation-perte">
              <span className="hidden xs:inline">J'ai perdu un document</span>
              <span className="xs:hidden">J'ai perdu</span>
            </button>
            <button role="tab" aria-selected={!isLoser} onClick={() => setSituation('TROUVAILLE')} className={tabClass('TROUVAILLE')} id="situation-trouvaille">
              <span className="hidden xs:inline">J'ai trouvé un document</span>
              <span className="xs:hidden">J'ai trouvé</span>
            </button>
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.ol
            key={situation}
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

            {STEPS[situation].map(({ icon: Icon, title, desc }, idx) => (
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
