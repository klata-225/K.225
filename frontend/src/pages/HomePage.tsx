import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Search } from 'lucide-react';
import { DeclarationPerte, DeclarationDecouverte, Testimonial } from '../types';
import HeroSection from '../components/home/HeroSection';
import TrustStrip from '../components/home/TrustStrip';
import WhyCommissariat from '../components/home/WhyCommissariat';
import Testimonials from '../components/home/Testimonials';
import FinalCTA from '../components/home/FinalCTA';
import HowItWorks from '../components/HowItWorks';
import PricingGrid from '../components/PricingGrid';
import FAQ from '../components/FAQ';

interface HomePageProps {
  onTriggerAuth: (mode?: 'login' | 'register') => void;
  /** Une personne connectée n'a pas besoin de s'inscrire pour réclamer */
  isLoggedIn?: boolean;
  setActiveSection: (section: string) => void;
  lossDeclarations: DeclarationPerte[];
  foundDeclarations: DeclarationDecouverte[];
  testimonials: Testimonial[];
  onDirectClaim: (foundDecId: string) => void;
  onOpenTerms: () => void;
}

const focusHeroSearch = () => {
  const input = document.getElementById('hero-search-input') as HTMLInputElement | null;
  if (!input) return;
  input.scrollIntoView({ behavior: 'smooth', block: 'center' });
  setTimeout(() => input.focus({ preventScroll: true }), 400);
};

export default function HomePage({
  onTriggerAuth,
  isLoggedIn,
  setActiveSection,
  lossDeclarations,
  foundDeclarations,
  testimonials,
  onDirectClaim,
  onOpenTerms,
}: HomePageProps) {
  // Barre d'action mobile : visible une fois la recherche du hero sortie de l'écran
  const [showMobileBar, setShowMobileBar] = useState(false);

  useEffect(() => {
    const target = document.getElementById('hero-search-form');
    if (!target) return;
    const observer = new IntersectionObserver(([entry]) => setShowMobileBar(!entry.isIntersecting && entry.boundingClientRect.top < 0));
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  return (
    <div id="view-home">
      <HeroSection
        isLoggedIn={isLoggedIn}
        onTriggerAuth={onTriggerAuth}
        setActiveSection={setActiveSection}
        lossDeclarations={lossDeclarations}
        foundDeclarations={foundDeclarations}
        onDirectClaim={onDirectClaim}
      />
      <TrustStrip />
      <HowItWorks />
      <WhyCommissariat />
      <PricingGrid />
      <Testimonials testimonials={testimonials} />
      <FAQ onOpenTerms={onOpenTerms} />
      <FinalCTA onSearch={focusHeroSearch} onFound={() => setActiveSection('declare-found')} />

      <AnimatePresence>
        {showMobileBar && (
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 400, damping: 40 }}
            className="md:hidden fixed inset-x-0 bottom-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex gap-2"
          >
            <button
              onClick={focusHeroSearch}
              className="flex-1 min-h-12 inline-flex items-center justify-center gap-2 bg-indigo-600 text-white font-semibold rounded-xl cursor-pointer active:scale-[0.98]"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
              Rechercher ma pièce
            </button>
            <button
              onClick={() => setActiveSection('declare-found')}
              className="min-h-12 px-4 inline-flex items-center justify-center bg-white border border-slate-200 text-slate-900 font-semibold rounded-xl cursor-pointer active:scale-[0.98]"
            >
              J'ai trouvé
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
