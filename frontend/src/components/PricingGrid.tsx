import React from 'react';
import { Pricing, cleDePalier, pourcentages } from '../data';
import { useTarifs } from '../lib/tarifs';
import { Info, Layers } from 'lucide-react';
import SectionHeader from './ui/SectionHeader';
import Reveal from './ui/Reveal';
import { SHORT_DOC_NAMES, docIcon } from './declaration/formKit';

const fcfa = (n: number) => n.toLocaleString('fr-FR');

/** Répartition d'un tarif en pourcentages : la part de l'inventeur d'abord, c'est elle qui motive le geste. */
function Breakdown({ pricing, inverse = false }: { pricing: Pricing; inverse?: boolean }) {
  const label = inverse ? 'text-indigo-100/85' : 'text-slate-600';
  const value = inverse ? 'text-white' : 'text-slate-700';
  const parts = pourcentages(pricing);
  const rows = [
    { label: "Pour l'inventeur", amount: parts.inventeur, strong: true },
    { label: 'Soutien au commissariat', amount: parts.police },
    { label: 'Frais KLATA', amount: parts.klata },
  ];
  return (
    <dl className="space-y-2 text-sm">
      {rows.map(row => (
        <div key={row.label} className="flex justify-between gap-3">
          <dt className={label}>{row.label}</dt>
          <dd
            className={`font-mono whitespace-nowrap ${
              row.strong ? `font-semibold ${inverse ? 'text-white' : 'text-emerald-800'}` : value
            }`}
          >
            {row.amount} %
          </dd>
        </div>
      ))}
    </dl>
  );
}

export default function PricingGrid() {
  const { paliers, pack } = useTarifs();
  return (
    <section className="py-20 sm:py-24 bg-slate-50" id="pricing-section">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
          <SectionHeader
            eyebrow="Tarifs"
            title="Une récompense fixe, connue d'avance"
            description="Le propriétaire paie un montant fixe selon le document. La plus grande part revient à la personne qui a rendu la pièce ; le reste soutient le commissariat et finance le service KLATA."
          />
        </Reveal>

        {/* Un palier par prix : les documents au même tarif partagent la même carte */}
        <ul className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-5" id="pricing-cards-container">
          {paliers.map((tier, i) => (
            <li key={cleDePalier(tier)}>
              <Reveal delay={i * 0.05} className="h-full p-6 bg-white rounded-3xl border border-slate-200 flex flex-col">
                <ul className="space-y-2.5" aria-label="Documents concernés">
                  {tier.docs.map(doc => {
                    const Icon = docIcon(doc.id);
                    return (
                      <li key={doc.id} className="flex items-center gap-3">
                        <span className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                          <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
                        </span>
                        <h3 className="font-semibold text-slate-900 leading-snug">{SHORT_DOC_NAMES[doc.id] ?? doc.name}</h3>
                      </li>
                    );
                  })}
                </ul>

                <p className="mt-5 font-display text-4xl font-semibold text-slate-900 tracking-tight">
                  {fcfa(tier.rewardAmount)}
                  <span className="ml-1.5 font-sans text-sm font-medium text-slate-500">FCFA</span>
                </p>
                <p className="text-sm text-slate-500">payés par le propriétaire, par document</p>
                {tier.packPrice !== undefined && tier.packPrice < tier.rewardAmount && (
                  <p className="mt-1 text-sm font-medium text-indigo-700">{fcfa(tier.packPrice)} FCFA dans un pack</p>
                )}

                <div className="mt-auto pt-6">
                  <div className="pt-4 border-t border-slate-100">
                    <Breakdown pricing={tier} />
                  </div>
                </div>
              </Reveal>
            </li>
          ))}
        </ul>

        {/* Pack multi-documents */}
        <Reveal delay={0.1}>
          <div
            id="pricing-pack-card"
            className="mt-5 p-6 sm:p-8 bg-indigo-600 text-white rounded-3xl grid grid-cols-1 lg:grid-cols-[auto_1fr_auto_minmax(16rem,auto)] lg:items-center gap-6"
          >
            <span className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" aria-hidden="true" />
            </span>

            <div className="min-w-0">
              <h3 className="font-display text-2xl font-semibold tracking-tight">Pack multi-documents</h3>
              <p className="mt-1 text-indigo-100/85">
                Dès {pack.minDocs} pièces trouvées par la même personne, chacune coûte moins cher et vous payez en
                une fois, jamais plus de {fcfa(pack.rewardAmount)} FCFA. C'est vous qui choisissez. Un pourboire
                éventuel s'y ajoute et revient à la personne qui les a trouvées.
              </p>
            </div>

            <p className="font-display text-4xl font-semibold tracking-tight lg:text-right">
              <span className="block font-sans text-sm font-medium text-indigo-100/80">au plus</span>
              {fcfa(pack.rewardAmount)}
              <span className="ml-1.5 font-sans text-sm font-medium text-indigo-100/80">FCFA</span>
            </p>

            <div className="pt-4 border-t border-white/15 lg:pt-0 lg:border-t-0 lg:pl-6 lg:border-l">
              <Breakdown pricing={pack} inverse />
            </div>
          </div>
        </Reveal>

        <div className="mt-12 max-w-3xl mx-auto flex flex-col sm:flex-row items-start gap-4 p-5 sm:p-6 bg-white rounded-2xl border border-slate-200">
          <span className="w-10 h-10 rounded-xl bg-accent-50 text-accent-700 flex items-center justify-center shrink-0">
            <Info className="w-5 h-5" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <h3 className="font-semibold text-slate-900">Vous avez trouvé un document ?</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Publier une découverte coûte <strong className="font-semibold text-slate-900">100 FCFA</strong>, une seule fois, même pour plusieurs pièces trouvées ensemble. Ce petit montant filtre les fausses annonces.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
