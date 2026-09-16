import React, { useState } from 'react';
import { DOCUMENT_CONFIGS, getDocumentPricing } from '../data';
import { IdCard, FileText, Award, CreditCard, Check, HelpCircle } from 'lucide-react';

export default function PricingGrid() {
  const [isMultipleDocs, setIsMultipleDocs] = useState(false);

  const getIcon = (iconName: string) => {
    switch (iconName) {
      case 'IdCard':
        return <IdCard className="w-8 h-8 text-indigo-600" />;
      case 'FileText':
        return <FileText className="w-8 h-8 text-indigo-600" />;
      case 'Award':
        return <Award className="w-8 h-8 text-indigo-600" />;
      case 'CreditCard':
        return <CreditCard className="w-8 h-8 text-indigo-600" />;
      default:
        return <FileText className="w-8 h-8 text-indigo-600" />;
    }
  };

  return (
    <section className="py-16 bg-white" id="pricing-section">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto space-y-4 mb-8">
          <h2 className="text-3xl font-black text-slate-900 tracking-tight animate-fade-in">
            Grille Tarifaire & <span className="text-indigo-600">Frais de Récompense</span>
          </h2>
          <p className="text-slate-600 font-medium">
            Des tarifs clairs, solidaires et transparents, adaptés selon le nombre de pièces d'identité égarées.
          </p>
        </div>

        {/* Dynamic Selector for Single vs Multiple Docs lost */}
        <div className="flex justify-center mb-10" id="pricing-mode-toggle">
          <div className="bg-slate-100 p-1.5 rounded-2xl border border-slate-200/80 inline-flex items-center gap-1 shadow-sm max-w-full">
            <button
              onClick={() => setIsMultipleDocs(false)}
              className={`px-3 sm:px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
                !isMultipleDocs
                  ? 'bg-white text-indigo-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
              id="toggle-single-doc"
            >
              <span className="hidden xs:inline">Document Unique</span>
              <span className="xs:hidden">Doc Unique</span>
            </button>
            <button
              onClick={() => setIsMultipleDocs(true)}
              className={`px-3 sm:px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
                isMultipleDocs
                  ? 'bg-white text-indigo-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
              id="toggle-multiple-docs"
            >
              <span className="hidden xs:inline">Plusieurs Documents (Tarif Réduit)</span>
              <span className="xs:hidden">Plusieurs Docs</span>
            </button>
          </div>
        </div>

        {/* Banner Info Déclaration Groupée */}
        <div className="mb-10 p-5 bg-indigo-50/60 rounded-2xl border border-indigo-100/50 flex flex-col sm:flex-row items-center sm:items-start gap-4 max-w-4xl mx-auto text-left animate-fade-in">
          <div className="p-3 bg-white rounded-xl shrink-0 border border-indigo-100/80 shadow-sm">
            <span className="text-lg font-black text-indigo-600">100 F</span>
          </div>
          <div className="space-y-1.5">
            <h4 className="font-extrabold text-indigo-950 text-sm">
              Activation Unique à 100 FCFA & Déclarations Groupées
            </h4>
            <p className="text-xs text-slate-600 leading-relaxed">
              Pour signaler un document trouvé, les frais d'activation de l'annonce sont de seulement <strong className="text-indigo-700 font-black">100 FCFA</strong> pour chaque type de document (CNI, Passeport, Permis de Conduire ou Carte Bancaire). 
              <br />
              <strong className="text-slate-800 font-extrabold">Filtre anti-spam intelligent & Avantage Groupé :</strong> Si vous retrouvez un lot de pièces d'identité appartenant à la même personne ou trouvées ensemble (par exemple dans un portefeuille perdu), la <strong className="text-indigo-700 font-black">déclaration en groupe vaut également 100 FCFA</strong> au total. Aucun frais supplémentaire n'est appliqué pour l'activation d'un groupe de documents !
            </p>
          </div>
        </div>

        {/* Pricing Cards Grid */}
        <div className="space-y-12" id="pricing-cards-container">
          {isMultipleDocs ? (
            <div className="space-y-10 animate-fade-in">
              {/* Featured "Panier du Marché" Basket Card */}
              <div className="max-w-2xl mx-auto pt-16 pb-6 relative">
                {/* Woven Basket Handle */}
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-56 h-36 border-[12px] border-amber-600/70 rounded-t-full pointer-events-none z-0"></div>
                
                {/* Woven Basket Card Body */}
                <div className="relative z-10 bg-gradient-to-b from-[#fcf7ec] to-[#f5ebd6] border-2 border-amber-500/50 rounded-b-[40px] rounded-t-[50px] p-6 sm:p-10 shadow-2xl shadow-amber-950/10 flex flex-col justify-between overflow-hidden group">
                  {/* Woven straw-like overlay accents */}
                  <div className="absolute inset-0 opacity-[0.04] bg-[radial-gradient(#000_15%,transparent_16%)] bg-[length:12px_12px] pointer-events-none"></div>
                  
                  {/* Floating Document Cards Sticking out of the Basket */}
                  <div className="flex justify-center -space-x-4 -mt-16 sm:-mt-20 mb-8 shrink-0 relative z-20">
                    <div className="p-4 bg-white rounded-2xl border border-amber-200/60 shadow-lg -rotate-[12deg] hover:rotate-0 hover:-translate-y-4 transition-all duration-300">
                      <IdCard className="w-8 h-8 text-indigo-600" />
                      <span className="text-[9px] font-black font-mono block mt-1 text-slate-400 text-center">CNI</span>
                    </div>
                    <div className="p-4 bg-white rounded-2xl border border-amber-200/60 shadow-lg -rotate-[4deg] hover:rotate-0 hover:-translate-y-4 transition-all duration-300">
                      <FileText className="w-8 h-8 text-rose-500" />
                      <span className="text-[9px] font-black font-mono block mt-1 text-slate-400 text-center">PASSPORT</span>
                    </div>
                    <div className="p-4 bg-white rounded-2xl border border-amber-200/60 shadow-lg rotate-[4deg] hover:rotate-0 hover:-translate-y-4 transition-all duration-300">
                      <Award className="w-8 h-8 text-amber-500" />
                      <span className="text-[9px] font-black font-mono block mt-1 text-slate-400 text-center">PERMIS</span>
                    </div>
                    <div className="p-4 bg-white rounded-2xl border border-amber-200/60 shadow-lg rotate-[12deg] hover:rotate-0 hover:-translate-y-4 transition-all duration-300">
                      <CreditCard className="w-8 h-8 text-emerald-500" />
                      <span className="text-[9px] font-black font-mono block mt-1 text-slate-400 text-center">CARTE</span>
                    </div>
                  </div>

                  {/* Header info */}
                  <div className="text-center space-y-3 max-w-md mx-auto relative z-10">
                    <div className="inline-flex items-center gap-1.5 bg-amber-600 text-white text-[10px] font-black px-3.5 py-1.5 rounded-full uppercase tracking-widest shadow-md shadow-amber-700/20">
                      <span>LE PANIER DU MARCHÉ</span>
                    </div>
                    <h3 className="text-2xl font-black text-amber-950 tracking-tight leading-none uppercase">
                      Offre Forfaitaire Multi-Pièces
                    </h3>
                    <p className="text-xs text-amber-900/80 leading-relaxed font-semibold">
                      Formule idéale en cas de perte de plusieurs documents (ex: portefeuille ou sacoche égarée). Déclarez l'intégralité du lot en une seule fois et récupérez tout au guichet sécurisé du commissariat.
                    </p>
                  </div>

                  {/* Bottom of the Basket Pricing ("En bas du panier") */}
                  <div className="mt-8 bg-[#eddcc4] border-2 border-[#dfcaac] p-6 rounded-3xl relative overflow-hidden shadow-inner">
                    <div className="relative space-y-4">
                      <span className="text-[10px] text-amber-950 font-black tracking-widest uppercase text-center block border-b border-amber-950/15 pb-2.5">
                        TARIFICATION EN BAS DU PANIER
                      </span>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-center divide-y md:divide-y-0 md:divide-x divide-amber-950/20">
                        {/* Lost owner price */}
                        <div className="pt-2 md:pt-0">
                          <span className="text-[10px] font-black text-amber-900 uppercase block tracking-wider">
                            Montant payé par le perdant
                          </span>
                          <strong className="text-amber-950 font-mono text-2xl font-black block mt-1 sm:text-3xl">
                            23 000 <span className="text-xs font-bold font-sans">FCFA</span>
                          </strong>
                          <span className="text-[9px] text-amber-800/80 block mt-1 font-bold">
                            Pour tout le portefeuille
                          </span>
                        </div>

                        {/* Klata Fee */}
                        <div className="pt-4 md:pt-0 md:pl-4">
                          <span className="text-[10px] font-black text-amber-900 uppercase block tracking-wider">
                            Frais de service KLATA
                          </span>
                          <strong className="text-amber-950 font-mono text-2xl font-black block mt-1 sm:text-3xl">
                            2 700 <span className="text-xs font-bold font-sans">FCFA</span>
                          </strong>
                          <span className="text-[9px] text-amber-800/80 block mt-1 font-bold">
                            Frais d'infrastructure & séquestre
                          </span>
                        </div>

                        {/* Inventor Reward */}
                        <div className="pt-4 md:pt-0 md:pl-4">
                          <span className="text-[10px] font-black text-emerald-900 uppercase block tracking-wider">
                            Récompense de l'Inventeur
                          </span>
                          <strong className="text-emerald-800 font-mono text-2xl font-black block mt-1 sm:text-3xl">
                            20 300 <span className="text-xs font-bold font-sans">FCFA</span>
                          </strong>
                          <span className="text-[9px] text-emerald-700 block mt-1 font-bold">
                            Fonds 100% garantis par séquestre
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Trust check */}
                  <div className="mt-6 pt-4 border-t border-amber-900/10 text-center text-[11px] text-amber-900 font-bold flex items-center justify-center gap-1.5">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                    Zéro frais supplémentaire pour l'ajout de pièces annexes (cartes d'étudiant, badge, etc.).
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Document Unique Standard Grid */
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {DOCUMENT_CONFIGS.map((doc) => {
                const pricing = getDocumentPricing(doc.id, false);
                
                return (
                  <div
                    key={doc.id}
                    className="relative p-6 bg-slate-50 hover:bg-white rounded-3xl border border-slate-100 hover:border-indigo-100 hover:shadow-xl hover:shadow-indigo-50/50 transition-all flex flex-col justify-between group"
                  >
                    {/* Card top */}
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="p-3 bg-white rounded-2xl group-hover:bg-indigo-50 transition-all border border-slate-100">
                          {getIcon(doc.icon)}
                        </div>
                        <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest bg-slate-200/50 px-2.5 py-1 rounded-full">
                          RÉCOMPENSE FIXE
                        </span>
                      </div>

                      <div>
                        <h4 className="font-bold text-slate-800 text-base leading-tight group-hover:text-indigo-900 transition-colors">
                          {doc.name}
                        </h4>
                        <p className="text-xs text-slate-400 mt-1">Frais d'activation de l'annonce : <strong className="text-indigo-600 font-mono">100 FCFA</strong></p>
                      </div>

                      <div className="pt-4 border-t border-slate-200/50 space-y-2.5">
                        <div className="flex justify-between items-center text-xs text-slate-500">
                          <span>Montant payé par le perdant :</span>
                          <strong className="text-slate-950 font-mono text-sm font-black">{pricing.rewardAmount.toLocaleString()} FCFA</strong>
                        </div>
                        <div className="flex justify-between items-center text-xs text-slate-400">
                          <span>Frais de service KLATA :</span>
                          <span className="font-mono text-slate-600">{pricing.klataCommission.toLocaleString()} FCFA</span>
                        </div>
                        <div className="flex justify-between items-center text-xs border-t border-slate-200/30 pt-2.5">
                          <span className="font-bold text-emerald-600">Récompense de l'Inventeur :</span>
                          <strong className="text-emerald-700 font-mono text-base font-black">{pricing.inventorShare.toLocaleString()} FCFA</strong>
                        </div>
                      </div>
                    </div>

                    {/* Card CTA note */}
                    <div className="mt-6 pt-3 border-t border-slate-200/40 text-[11px] text-slate-400 flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      Fonds 100% garantis par séquestre.
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Pricing notice info */}
        <div className="mt-12 p-6 bg-slate-50 rounded-3xl border border-slate-100 max-w-4xl mx-auto space-y-4">
          <h4 className="font-bold text-slate-800 text-sm flex items-center gap-1.5">
            <HelpCircle className="w-4 h-4 text-indigo-500" />
            Pourquoi ces tarifs, filtres et commissions ?
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-slate-600 text-left">
            <div className="space-y-1">
              <p className="font-semibold text-slate-800">1. Gratification solidaire & accessible</p>
              <p>Les récompenses sont calibrées pour inciter au civisme et au retour honnête des pièces d'identité, sans jamais peser financièrement sur le perdant de manière abusive.</p>
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-slate-800">2. Maintien et sécurisation</p>
              <p>Les frais de service de KLATA financent le support opérationnel, la vérification par OTP sécurisé des numéros, et l'intégration de la passerelle de paiement Mobile Money nationale.</p>
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-slate-800">3. Avantage "Plusieurs Documents"</p>
              <p>En cas de perte de plusieurs documents (comme la perte d'un portefeuille), les tarifs sont réduits pour alléger le budget de récupération de toutes vos pièces d'identité.</p>
            </div>
          </div>
        </div>

      </div>
    </section>
  );
}
