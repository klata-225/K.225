import React from 'react';
import { Check, ArrowRight } from 'lucide-react';
import { DeclarationPerte, DeclarationDecouverte } from '../../types';
import HeroSearch from './HeroSearch';
import EscrowFlowCard from './EscrowFlowCard';

interface HeroSectionProps {
  onTriggerAuth: (mode?: 'login' | 'register') => void;
  isLoggedIn?: boolean;
  setActiveSection: (section: string) => void;
  lossDeclarations: DeclarationPerte[];
  foundDeclarations: DeclarationDecouverte[];
  onDirectClaim?: (foundDecId: string) => void;
}

const PROMISES = [
  'Déclarer une perte : gratuit, sans compte',
  'Vous voyez la pièce avant de payer',
  'Remise au commissariat partenaire',
];

export default function HeroSection({ onTriggerAuth, setActiveSection, lossDeclarations, foundDeclarations, onDirectClaim, isLoggedIn }: HeroSectionProps) {
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-indigo-50/60 via-white to-white" id="hero-banner">
      <div
        className="absolute inset-0 -z-0 opacity-[0.35] [background-image:radial-gradient(#C3D5F0_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,black,transparent_70%)]"
        aria-hidden="true"
      />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16 sm:pt-16 lg:pt-20 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          <div className="lg:col-span-7 space-y-7 text-center lg:text-left">
            <p className="inline-flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200 rounded-full text-sm font-medium text-slate-700 shadow-sm">
              <span className="flex gap-0.5" aria-hidden="true">
                <span className="w-1.5 h-3 rounded-sm bg-accent-600" />
                <span className="w-1.5 h-3 rounded-sm bg-slate-200" />
                <span className="w-1.5 h-3 rounded-sm bg-emerald-600" />
              </span>
              Tiers de confiance · Côte d'Ivoire
            </p>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold text-slate-900 tracking-tight leading-[1.05]">
              Égarez moins,
              <br />
              <span className="text-indigo-600">restituez plus.</span>
            </h1>

            <p className="text-lg text-slate-600 leading-relaxed max-w-xl mx-auto lg:mx-0">
              Cherchez le nom inscrit sur votre pièce. Si quelqu'un l'a rapportée, on vous le dit tout de suite — et vous
              voyez la photo avant de payer la moindre récompense. La remise se fait au commissariat.
            </p>

            <HeroSearch
            isLoggedIn={isLoggedIn}
              lossDeclarations={lossDeclarations}
              foundDeclarations={foundDeclarations}
              setActiveSection={setActiveSection}
              onDirectClaim={onDirectClaim}
            />

            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-6 gap-y-1 text-sm">
              <button
                type="button"
                onClick={() => setActiveSection('declare-found')}
                className="inline-flex items-center gap-1.5 font-semibold text-emerald-800 hover:text-emerald-900 min-h-11 cursor-pointer group"
                id="hero-found-btn"
              >
                J'ai trouvé un document
                <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('declare-lost')}
                className="inline-flex items-center gap-1.5 font-semibold text-slate-700 hover:text-slate-900 min-h-11 cursor-pointer group"
                id="hero-lost-btn"
              >
                Déclarer une perte
                <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
              </button>
            </div>

            <ul className="flex flex-col sm:flex-row flex-wrap items-center justify-center lg:justify-start gap-x-6 gap-y-2 pt-2">
              {PROMISES.map(promise => (
                <li key={promise} className="inline-flex items-center gap-2 text-sm text-slate-600">
                  <Check className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                  {promise}
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-5">
            <EscrowFlowCard />
          </div>
        </div>
      </div>
    </section>
  );
}
