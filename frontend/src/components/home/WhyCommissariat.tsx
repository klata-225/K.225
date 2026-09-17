import React from 'react';
import { UserX, Lock, RotateCcw } from 'lucide-react';
import SectionHeader from '../ui/SectionHeader';
import { LogoWatermark } from '../ui/Logo';
import Reveal from '../ui/Reveal';

const REASONS = [
  {
    icon: UserX,
    title: 'Aucun rendez-vous entre inconnus',
    text: "L'inventeur dépose la pièce auprès de l'officier de garde. Le propriétaire vient la retirer ensuite. Personne n'a besoin de se rencontrer.",
  },
  {
    icon: Lock,
    title: "L'argent ne bouge qu'à la remise",
    text: "La récompense reste bloquée par KLATA. Elle n'est versée à l'inventeur que lorsque l'officier a validé la restitution avec le code de retrait.",
  },
  {
    icon: RotateCcw,
    title: 'Remboursé si la remise échoue',
    text: "Si la pièce n'est pas déposée ou ne correspond pas, la récompense consignée est intégralement recréditée sur votre Mobile Money.",
  },
];

export default function WhyCommissariat() {
  return (
    <section className="relative overflow-hidden bg-indigo-600 py-20 sm:py-24" id="why-commissariat-section">
      <div className="absolute -top-40 -right-40 w-[32rem] h-[32rem] rounded-full bg-indigo-500/40 blur-3xl" aria-hidden="true" />
      <LogoWatermark className="hidden lg:block top-14 right-10 xl:right-20" size="w-64 h-64" />
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
          <SectionHeader
            tone="dark"
            eyebrow="Pourquoi le commissariat ?"
            title="Zéro arnaque, zéro chantage"
            description="Récupérer une pièce d'identité ne devrait jamais être risqué. C'est pour ça que chaque restitution passe par un commissariat partenaire."
          />
        </Reveal>

        <ul className="mt-14 grid grid-cols-1 md:grid-cols-3 gap-5">
          {REASONS.map(({ icon: Icon, title, text }, i) => (
            <li key={title}>
              <Reveal delay={i * 0.08} className="h-full p-6 sm:p-7 rounded-3xl bg-white/[0.06] border border-white/10">
                <span className="w-11 h-11 rounded-xl bg-accent-700 text-white flex items-center justify-center">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </span>
                <h3 className="mt-5 text-lg font-semibold text-white">{title}</h3>
                <p className="mt-2 text-sm text-indigo-100/80 leading-relaxed">{text}</p>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
