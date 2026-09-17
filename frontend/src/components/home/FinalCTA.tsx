import React from 'react';
import { Search } from 'lucide-react';
import Button from '../ui/Button';
import Reveal from '../ui/Reveal';

interface FinalCTAProps {
  onSearch: () => void;
  onFound: () => void;
}

export default function FinalCTA({ onSearch, onFound }: FinalCTAProps) {
  return (
    <section className="py-16 sm:py-20 bg-white">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="relative overflow-hidden rounded-3xl bg-accent-50 border border-accent-100 px-6 py-12 sm:px-12 text-center">
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-slate-900 tracking-tight">
              Votre pièce a peut-être déjà été retrouvée.
            </h2>
            <p className="mt-3 text-slate-600 max-w-xl mx-auto">
              La recherche est gratuite et ne prend que quelques secondes.
            </p>
            <div className="mt-8 flex flex-col xs:flex-row items-center justify-center gap-3">
              <Button size="lg" onClick={onSearch} className="w-full xs:w-auto">
                <Search className="w-5 h-5" aria-hidden="true" />
                Rechercher ma pièce
              </Button>
              <Button size="lg" variant="secondary" onClick={onFound} className="w-full xs:w-auto">
                J'ai trouvé un document
              </Button>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
