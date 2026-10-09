import React from 'react';
import { DOCUMENT_CONFIGS, getDocumentPricing, MULTI_DOC_PACK } from '../data';
import { IdCard, FileText, Award, CreditCard, Info, Layers } from 'lucide-react';
import SectionHeader from './ui/SectionHeader';
import Reveal from './ui/Reveal';

const ICONS: Record<string, React.ElementType> = { IdCard, FileText, Award, CreditCard };
const fcfa = (n: number) => n.toLocaleString('fr-FR');

export default function PricingGrid() {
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

        <ul className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5" id="pricing-cards-container">
          {DOCUMENT_CONFIGS.map((doc, i) => {
            const pricing = getDocumentPricing(doc.id);
            const Icon = ICONS[doc.icon] ?? FileText;
            return (
              <li key={doc.id}>
                <Reveal delay={i * 0.05} className="h-full p-6 bg-white rounded-3xl border border-slate-200 flex flex-col">
                  <span className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 font-semibold text-slate-900 leading-snug">{doc.name}</h3>

                  <p className="mt-4 font-display text-4xl font-semibold text-slate-900 tracking-tight">
                    {fcfa(pricing.rewardAmount)}
                    <span className="ml-1.5 font-sans text-sm font-medium text-slate-500">FCFA</span>
                  </p>
                  <p className="text-sm text-slate-500">payés par le propriétaire</p>

                  <dl className="mt-6 pt-4 border-t border-slate-100 space-y-2 text-sm">
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-600">Inventeur</dt>
                      <dd className="font-mono font-semibold text-emerald-800">{fcfa(pricing.inventorShare)} F</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-600">Soutien police</dt>
                      <dd className="font-mono text-slate-700">{fcfa(pricing.policeShare)} F</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-600">Frais KLATA</dt>
                      <dd className="font-mono text-slate-700">{fcfa(pricing.klataCommission)} F</dd>
                    </div>
                  </dl>
                </Reveal>
              </li>
            );
          })}
        </ul>

        {/* Pack multi-documents */}
        <Reveal delay={0.1}>
          <div
            id="pricing-pack-card"
            className="mt-5 p-6 sm:p-8 bg-indigo-600 text-white rounded-3xl flex flex-col lg:flex-row lg:items-center gap-6"
          >
            <span className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" aria-hidden="true" />
            </span>

            <div className="flex-1 min-w-0">
              <h3 className="font-display text-2xl font-semibold tracking-tight">Pack multi-documents</h3>
              <p className="mt-1 text-indigo-100/85">
                Un portefeuille entier retrouvé ({MULTI_DOC_PACK.minDocs} pièces et plus) : un seul prix, au lieu
                d'additionner chaque document.
              </p>
            </div>

            <div className="lg:text-right shrink-0">
              <p className="font-display text-4xl font-semibold tracking-tight">
                {fcfa(MULTI_DOC_PACK.rewardAmount)}
                <span className="ml-1.5 font-sans text-sm font-medium text-indigo-100/70">FCFA</span>
              </p>
              <p className="mt-2 text-sm text-indigo-100/85">
                Inventeur <strong className="font-mono font-semibold text-white">{fcfa(MULTI_DOC_PACK.inventorShare)} F</strong>
                <span className="mx-2 text-indigo-100/40" aria-hidden="true">·</span>
                Police <strong className="font-mono font-semibold text-white">{fcfa(MULTI_DOC_PACK.policeShare)} F</strong>
                <span className="mx-2 text-indigo-100/40" aria-hidden="true">·</span>
                KLATA <strong className="font-mono font-semibold text-white">{fcfa(MULTI_DOC_PACK.klataCommission)} F</strong>
              </p>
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
