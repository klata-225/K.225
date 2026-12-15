import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Lock, Landmark, BadgeCheck } from 'lucide-react';
import { Pricing, pourcentages } from '../../data';
import { useTarifs } from '../../lib/tarifs';

const fcfa = (n: number) => `${n.toLocaleString('fr-FR')} FCFA`;

/** Étapes du parcours, avec les montants de la grille en vigueur pour une CNI. */
const stepsFor = (cni: Pricing) => [
  {
    icon: Lock,
    who: 'Le propriétaire',
    title: 'Consigne la récompense',
    detail: `Après avoir vérifié l'aperçu · ${fcfa(cni.rewardAmount)} bloqués`,
  },
  {
    icon: Landmark,
    who: "L'inventeur",
    title: 'Dépose la CNI au commissariat',
    detail: 'Reçu de dépôt remis par l’officier',
  },
  {
    icon: BadgeCheck,
    who: "L'officier",
    title: 'Valide la restitution',
    detail: `${fcfa(cni.inventorShare)} crédités à l'inventeur`,
  },
];

/** Schéma du parcours séquestre : les étapes s'allument l'une après l'autre. */
export default function EscrowFlowCard() {
  const cni = useTarifs().tarifDe('cni');
  const STEPS = stepsFor(cni);
  const parts = pourcentages(cni);
  const reduceMotion = useReducedMotion();
  const [active, setActive] = useState(reduceMotion ? STEPS.length - 1 : 0);

  useEffect(() => {
    if (reduceMotion) return;
    const timer = setInterval(() => setActive(i => (i + 1) % STEPS.length), 2200);
    return () => clearInterval(timer);
  }, [reduceMotion]);

  return (
    <figure className="relative mx-auto w-full max-w-md bg-white border border-slate-200 rounded-3xl shadow-2xl shadow-indigo-900/10 p-6 sm:p-7" id="hero-interactive-graphic">
      <figcaption className="flex items-center justify-between pb-5 border-b border-slate-100">
        <div>
          <p className="text-xs font-medium text-slate-500">Exemple · Carte d'identité</p>
          <p className="font-display text-lg font-semibold text-slate-900">Le séquestre KLATA</p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-full">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" aria-hidden="true" />
          Protégé
        </span>
      </figcaption>

      <ol className="relative pt-5 space-y-2">
        <span className="absolute left-[1.35rem] top-9 bottom-9 w-px bg-slate-200" aria-hidden="true" />
        {STEPS.map((step, i) => {
          const Icon = step.icon;
          const isActive = i === active;
          const isDone = i < active;
          return (
            <li key={step.title} className="relative flex gap-4 p-2 rounded-2xl">
              {isActive && (
                <motion.span
                  layoutId="escrow-highlight"
                  className="absolute inset-0 bg-indigo-50 rounded-2xl"
                  transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                  aria-hidden="true"
                />
              )}
              <span
                className={`relative z-10 w-7 h-7 mt-0.5 ml-1 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                  isActive || isDone ? 'bg-indigo-600 text-white' : 'bg-white border border-slate-200 text-slate-400'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
              <div className="relative z-10 min-w-0">
                <p className="text-xs font-medium text-slate-600">{step.who}</p>
                <p className="font-semibold text-slate-900">{step.title}</p>
                <p className="text-sm text-slate-600">{step.detail}</p>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="mt-5 pt-5 border-t border-slate-100 grid grid-cols-3 gap-3 text-sm">
        <div>
          <p className="text-xs text-slate-500">Inventeur</p>
          <p className="font-chiffre tabular-nums font-semibold text-emerald-800">{parts.inventeur} %</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Soutien police</p>
          <p className="font-chiffre tabular-nums font-semibold text-slate-700">{parts.police} %</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Frais KLATA</p>
          <p className="font-chiffre tabular-nums font-semibold text-slate-700">{parts.klata} %</p>
        </div>
      </div>
    </figure>
  );
}
