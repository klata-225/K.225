import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { HelpCircle, ChevronDown, ShieldCheck, Wallet, RefreshCw, Landmark } from 'lucide-react';

interface FAQItem {
  question: string;
  answer: string;
  icon: React.ReactNode;
  category: string;
}

export default function FAQ() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const faqItems: FAQItem[] = [
    {
      category: 'séquestre',
      icon: <ShieldCheck className="w-5 h-5 text-indigo-600" />,
      question: "Qu'est-ce que le système de séquestre (escrow) de KLATA ?",
      answer: "Le séquestre KLATA est un tiers de confiance numérique. Lorsque vous déclarez avoir perdu une pièce d'identité et qu'un inventeur la retrouve, vous versez le montant de la récompense sur un compte transitoire sécurisé. Les fonds restent bloqués de manière inviolable et ne sont reversés à l'inventeur que lorsque la restitution physique a été certifiée conforme par un officier de police dans un commissariat partenaire."
    },
    {
      category: 'récompense',
      icon: <Wallet className="w-5 h-5 text-emerald-600" />,
      question: "Comment la récompense est-elle calculée et reversée à l'inventeur ?",
      answer: "Pour éviter de pénaliser le propriétaire de la pièce perdue, le montant de la récompense est volontairement fixé à un niveau très bas et socialement accessible (ex. seulement 5 000 FCFA pour une CNI, ou 10 000 FCFA pour un Passeport ou une Carte Bancaire). Lors de la restitution certifiée en commissariat, l'inventeur reçoit automatiquement sa part majoritaire nette directement sur son compte mobile money (Wave, Orange Money ou MTN MoMo), le reliquat servant à couvrir la sécurisation du séquestre et le fonctionnement de KLATA."
    },
    {
      category: 'séquestre',
      icon: <Landmark className="w-5 h-5 text-indigo-600" />,
      question: "Comment se déroule la restitution physique dans le commissariat ?",
      answer: "Pour éradiquer tout risque de racket, d'agression ou de chantage, la rencontre se fait obligatoirement dans un commissariat de police partenaire. L'inventeur s'y présente avec le document trouvé et son code de dépôt. Le propriétaire s'y présente avec son code de libération. L'officier de garde vérifie visuellement la correspondance de la pièce d'identité et valide l'échange dans son interface, ce qui libère instantanément l'argent bloqué."
    },
    {
      category: 'séquestre',
      icon: <RefreshCw className="w-5 h-5 text-amber-600" />,
      question: "Que se passe-t-il si l'inventeur ne vient pas ou si le document n'est pas le mien ?",
      answer: "C'est la force du séquestre KLATA : si l'inventeur ne se présente pas au rendez-vous convenu ou si la pièce présentée est frauduleuse, les fonds consignés vous sont intégralement recrédités sur votre compte mobile money. L'inventeur ne peut absolument pas toucher un seul franc sans la validation matérielle par l'officier de police."
    },
    {
      category: 'récompense',
      icon: <Wallet className="w-5 h-5 text-emerald-600" />,
      question: "Pourquoi l'inventeur doit-il s'acquitter d'un droit forfaitaire de 100 FCFA ?",
      answer: "Ce micro-paiement de 100 FCFA lors du dépôt d'une annonce de découverte (que ce soit pour une CNI, un Passeport, un Permis de Conduire ou une Carte Bancaire) sert de filtre anti-spam très efficace pour confirmer le sérieux du signalement. De plus, si vous trouvez plusieurs documents ensemble (comme un portefeuille contenant plusieurs pièces d'identité), la déclaration en groupe vaut également 100 FCFA au total, sans aucun surcoût !"
    },
    {
      category: 'general',
      icon: <HelpCircle className="w-5 h-5 text-slate-600" />,
      question: "Le service de recherche de documents est-il payant pour les perdants ?",
      answer: "Non, l'enregistrement d'une perte de pièce d'identité et la mise en correspondance automatique (matching) sont 100% gratuits. Vous n'effectuez aucun versement de récompense avant qu'un inventeur sérieux n'ait physiquement déclaré et déposé votre pièce dans un de nos commissariats relais."
    }
  ];

  const categories = [
    { id: 'all', label: 'Toutes les questions' },
    { id: 'séquestre', label: 'Séquestre & Sécurité' },
    { id: 'récompense', label: 'Récompenses & Mobile Money' }
  ];

  const filteredItems = faqItems.filter(
    item => selectedCategory === 'all' || item.category === selectedCategory
  );

  const toggleAccordion = (index: number) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  return (
    <section className="py-16 bg-white border-b border-slate-100" id="faq-section">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="text-center space-y-4 mb-10">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-50 text-indigo-800 border border-indigo-200/50 text-[10px] font-black rounded-full uppercase tracking-wider shadow-sm">
            <HelpCircle className="w-3.5 h-3.5" /> Questions fréquentes
          </span>
          <h2 className="text-3xl font-black text-slate-900 tracking-tight">
            Des réponses claires pour une <span className="text-indigo-600">confiance totale</span>
          </h2>
          <p className="text-sm text-slate-500 font-medium max-w-2xl mx-auto">
            Comment fonctionne le paiement bloqué ? Comment garantit-on l'échange physique ? Découvrez les coulisses de la sécurité citoyenne de KLATA.
          </p>
        </div>

        {/* Category Filters */}
        <div className="flex flex-wrap justify-center gap-2 mb-8">
          {categories.map(cat => (
            <button
              key={cat.id}
              onClick={() => {
                setSelectedCategory(cat.id);
                setOpenIndex(0); // Reset accordion to first item of new filter
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer ${
                selectedCategory === cat.id
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-slate-900'
              }`}
              id={`faq-cat-filter-${cat.id}`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Accordions list */}
        <div className="space-y-4" id="faq-accordions-container">
          {filteredItems.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div
                key={idx}
                className={`border rounded-2xl transition-all duration-300 ${
                  isOpen
                    ? 'border-indigo-100 bg-gradient-to-br from-indigo-50/20 to-white shadow-sm'
                    : 'border-slate-100 hover:border-slate-200 bg-white'
                }`}
                id={`faq-item-${idx}`}
              >
                {/* Accordion Trigger */}
                <button
                  onClick={() => toggleAccordion(idx)}
                  className="w-full text-left p-5 flex items-start gap-4 cursor-pointer focus:outline-none"
                  aria-expanded={isOpen}
                >
                  <div className={`p-2.5 rounded-xl shrink-0 ${
                    isOpen ? 'bg-indigo-50 text-indigo-600' : 'bg-slate-50 text-slate-400'
                  }`}>
                    {item.icon}
                  </div>
                  <div className="flex-grow pt-0.5">
                    <h3 className={`text-sm sm:text-base font-extrabold transition-colors leading-snug ${
                      isOpen ? 'text-indigo-950' : 'text-slate-800'
                    }`}>
                      {item.question}
                    </h3>
                  </div>
                  <div className="shrink-0 pt-1">
                    <ChevronDown
                      className={`w-5 h-5 text-slate-400 transition-transform duration-300 ${
                        isOpen ? 'transform rotate-180 text-indigo-600' : ''
                      }`}
                    />
                  </div>
                </button>

                {/* Accordion Content */}
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2, ease: 'easeInOut' }}
                      className="overflow-hidden"
                    >
                      <div className="px-5 pb-5 pl-[62px] text-xs sm:text-sm text-slate-600 leading-relaxed font-medium">
                        {item.answer}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>

        {/* Contact/Support notice */}
        <div className="mt-12 p-6 bg-slate-50 border border-slate-100 rounded-3xl text-center space-y-3 max-w-xl mx-auto">
          <p className="text-xs text-slate-500 font-semibold leading-relaxed">
            Vous avez d'autres questions sur nos commissariats de police relais ou sur l'intégration des API Mobile Money ?
          </p>
          <button
            onClick={() => {
              const root = document.getElementById('app-root-container');
              if (root) {
                // Smooth scroll to footer which contains info or handle contact action
                const footer = document.getElementById('main-footer');
                if (footer) {
                  footer.scrollIntoView({ behavior: 'smooth' });
                }
              }
            }}
            className="inline-flex items-center gap-1 text-xs font-black text-indigo-600 hover:text-indigo-800 cursor-pointer"
          >
            Consulter nos partenaires légaux & supports →
          </button>
        </div>

      </div>
    </section>
  );
}
