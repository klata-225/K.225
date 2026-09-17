import React, { useState } from 'react';
import { DOCUMENT_CONFIGS, getDocumentPricing } from '../data';
import { IdCard, FileText, Award, CreditCard, Info } from 'lucide-react';
import SectionHeader from './ui/SectionHeader';
import Reveal from './ui/Reveal';

const ICONS: Record<string, React.ElementType> = { IdCard, FileText, Award, CreditCard };
const fcfa = (n: number) => n.toLocaleString('fr-FR');

export default function PricingGrid() {
  const [isMultipleDocs, setIsMultipleDocs] = useState(false);

  // Exemple de portefeuille perdu : CNI + permis + carte bancaire
  const walletExample = ['cni', 'license', 'bank-card'].reduce((sum, id) => sum + getDocumentPricing(id, true).rewardAmount, 0);

  const tabClass = (active: boolean) =>
    `min-h-11 px-4 sm:px-5 rounded-xl text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
      active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
    }`;

  return (
    <section className="py-20 sm:py-24 bg-slate-50" id="pricing-section">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
          <SectionHeader
            eyebrow="Tarifs"
            title="Une récompense fixe, connue d'avance"
            description="Le propriétaire paie un montant fixe selon le document. 90 % reviennent à l'inventeur, 10 % financent le séquestre et le service."
          />
        </Reveal>

        <div className="mt-8 flex justify-center" id="pricing-mode-toggle">
          <div className="inline-flex p-1 bg-slate-200/70 rounded-2xl" role="tablist" aria-label="Nombre de documents perdus">
            <button role="tab" aria-selected={!isMultipleDocs} onClick={() => setIsMultipleDocs(false)} className={tabClass(!isMultipleDocs)} id="toggle-single-doc">
              Un document
            </button>
            <button role="tab" aria-selected={isMultipleDocs} onClick={() => setIsMultipleDocs(true)} className={tabClass(isMultipleDocs)} id="toggle-multiple-docs">
              <span className="hidden xs:inline">Plusieurs documents (tarif réduit)</span>
              <span className="xs:hidden">Plusieurs (réduit)</span>
            </button>
          </div>
        </div>

        <ul className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5" id="pricing-cards-container">
          {DOCUMENT_CONFIGS.map((doc, i) => {
            const pricing = getDocumentPricing(doc.id, isMultipleDocs);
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
                      <dt className="text-slate-600">Inventeur (90 %)</dt>
                      <dd className="font-mono font-semibold text-emerald-800">{fcfa(pricing.inventorShare)} F</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-slate-600">Frais KLATA (10 %)</dt>
                      <dd className="font-mono text-slate-700">{fcfa(pricing.klataCommission)} F</dd>
                    </div>
                  </dl>
                </Reveal>
              </li>
            );
          })}
        </ul>

        {isMultipleDocs && (
          <p className="mt-6 text-center text-sm text-slate-600 animate-fade-in">
            Exemple : un portefeuille avec CNI, permis et carte bancaire revient à{' '}
            <strong className="font-semibold text-slate-900">{fcfa(walletExample)} FCFA</strong> au total.
          </p>
        )}

        <div className="mt-12 max-w-3xl mx-auto flex flex-col sm:flex-row items-start gap-4 p-5 sm:p-6 bg-white rounded-2xl border border-slate-200">
          <span className="w-10 h-10 rounded-xl bg-accent-50 text-accent-700 flex items-center justify-center shrink-0">
            <Info className="w-5 h-5" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <h3 className="font-semibold text-slate-900">Vous avez trouvé un document ?</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Publier une découverte coûte <strong className="font-semibold text-slate-900">100 FCFA</strong>, une seule fois, même pour plusieurs pièces trouvées ensemble. Ce petit montant filtre les fausses annonces.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
