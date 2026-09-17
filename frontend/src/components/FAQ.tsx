import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Plus } from 'lucide-react';
import SectionHeader from './ui/SectionHeader';
import Reveal from './ui/Reveal';

interface FAQItem {
  question: string;
  answer: string;
  category: 'séquestre' | 'récompense' | 'general';
}

const FAQ_ITEMS: FAQItem[] = [
  {
    category: 'séquestre',
    question: "Qu'est-ce que le séquestre KLATA ?",
    answer: "C'est un tiers de confiance. Quand un inventeur a retrouvé votre pièce, vous versez la récompense sur un compte sécurisé. L'argent y reste bloqué et n'est versé à l'inventeur qu'après validation de la restitution par un officier, dans un commissariat partenaire.",
  },
  {
    category: 'general',
    question: 'Déclarer une perte est-il payant ?',
    answer: "Non. La déclaration de perte et la recherche de correspondance sont gratuites. Vous ne payez la récompense qu'une fois qu'un inventeur a signalé votre pièce et que la correspondance est confirmée.",
  },
  {
    category: 'séquestre',
    question: 'Comment se passe la restitution au commissariat ?',
    answer: "L'inventeur dépose la pièce auprès de l'officier de garde d'un commissariat partenaire. Vous recevez alors l'adresse et votre code de retrait, et vous avez 48 h pour vous y rendre. L'officier vérifie la pièce et votre code, puis valide la restitution : la récompense est libérée. Vous n'avez jamais besoin de rencontrer l'inventeur.",
  },
  {
    category: 'séquestre',
    question: "Et si la pièce n'est pas déposée ou n'est pas la mienne ?",
    answer: "La récompense consignée vous est intégralement recréditée sur votre compte Mobile Money. L'inventeur ne touche rien sans la validation de l'officier.",
  },
  {
    category: 'récompense',
    question: 'Comment la récompense est-elle calculée ?',
    answer: "Elle est fixe et volontairement accessible : par exemple 5 000 FCFA pour une CNI ou 10 000 FCFA pour un passeport. L'inventeur reçoit 90 % par Mobile Money (Wave, Orange Money ou MTN MoMo), les 10 % restants financent le séquestre et le service. Les tarifs sont réduits si vous avez perdu plusieurs documents.",
  },
  {
    category: 'récompense',
    question: "Pourquoi l'inventeur paie-t-il 100 FCFA ?",
    answer: 'Ce petit montant filtre les fausses annonces. Il est payé une seule fois, même pour plusieurs pièces trouvées ensemble (un portefeuille, par exemple).',
  },
];

const CATEGORIES = [
  { id: 'all', label: 'Toutes' },
  { id: 'séquestre', label: 'Sécurité' },
  { id: 'récompense', label: 'Récompense' },
];

interface FAQProps {
  onOpenTerms?: () => void;
}

export default function FAQ({ onOpenTerms }: FAQProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const [selectedCategory, setSelectedCategory] = useState('all');

  const filteredItems = FAQ_ITEMS.filter(item => selectedCategory === 'all' || item.category === selectedCategory);

  return (
    <section className="py-20 sm:py-24 bg-white" id="faq-section">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
          <SectionHeader eyebrow="Questions fréquentes" title="Tout ce qu'il faut savoir" />
        </Reveal>

        <div className="mt-8 flex flex-wrap justify-center gap-2">
          {CATEGORIES.map(cat => (
            <button
              key={cat.id}
              onClick={() => {
                setSelectedCategory(cat.id);
                setOpenIndex(0);
              }}
              aria-pressed={selectedCategory === cat.id}
              className={`min-h-10 px-4 rounded-full text-sm font-medium transition-colors cursor-pointer ${
                selectedCategory === cat.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
              id={`faq-cat-filter-${cat.id}`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="mt-8 divide-y divide-slate-200 border-y border-slate-200" id="faq-accordions-container">
          {filteredItems.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.question} id={`faq-item-${idx}`}>
                <h3>
                  <button
                    onClick={() => setOpenIndex(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between gap-4 py-5 text-left cursor-pointer group"
                    aria-expanded={isOpen}
                    aria-controls={`faq-panel-${idx}`}
                  >
                    <span className="font-semibold text-slate-900 group-hover:text-indigo-600 transition-colors">{item.question}</span>
                    <Plus
                      className={`w-5 h-5 shrink-0 text-slate-500 transition-transform duration-300 ${isOpen ? 'rotate-45 text-indigo-600' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </h3>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      id={`faq-panel-${idx}`}
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2, ease: 'easeInOut' }}
                      className="overflow-hidden"
                    >
                      <p className="pb-5 pr-9 text-slate-600 leading-relaxed">{item.answer}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>

        {onOpenTerms && (
          <p className="mt-10 text-center text-sm text-slate-600">
            Une autre question ?{' '}
            <button onClick={onOpenTerms} className="font-semibold text-indigo-600 hover:text-indigo-800 underline underline-offset-2 cursor-pointer">
              Consultez les conditions générales
            </button>
          </p>
        )}
      </div>
    </section>
  );
}
