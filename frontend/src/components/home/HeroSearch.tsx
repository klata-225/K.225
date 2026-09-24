import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Search, MapPin, CalendarDays, X, SearchX, ArrowRight } from 'lucide-react';
import { DeclarationPerte, DeclarationDecouverte } from '../../types';
import { DOCUMENT_CONFIGS } from '../../data';
import Button from '../ui/Button';

interface SearchResult {
  id?: string;
  type: 'perte' | 'decouverte';
  name: string;
  docType: string;
  place: string;
  status: string;
  date: string;
}

interface HeroSearchProps {
  /** Sans compte, réclamer une pièce commence par l'inscription */
  isLoggedIn?: boolean;
  lossDeclarations: DeclarationPerte[];
  foundDeclarations: DeclarationDecouverte[];
  setActiveSection: (section: string) => void;
  onDirectClaim?: (foundDecId: string) => void;
}

const docName = (typeId: string) => DOCUMENT_CONFIGS.find(d => d.id === typeId)?.name || typeId;

function findMatches(query: string, lossDeclarations: DeclarationPerte[], foundDeclarations: DeclarationDecouverte[]): SearchResult[] {
  const q = query.toLowerCase().trim();
  const results: SearchResult[] = [];

  foundDeclarations.forEach(found => {
    if (found.ownerName.toLowerCase().includes(q)) {
      results.push({
        id: found.id,
        type: 'decouverte',
        name: found.ownerName,
        docType: docName(found.documentTypeId),
        place: found.foundPlace,
        status: found.status,
        date: found.foundDate,
      });
    }
  });

  lossDeclarations.forEach(loss => {
    if (loss.ownerName.toLowerCase().includes(q)) {
      results.push({
        type: 'perte',
        name: loss.ownerName,
        docType: docName(loss.documentTypeId),
        place: loss.lostPlace,
        status: loss.status,
        date: loss.lostDate,
      });
    }
  });

  // Jeu de démonstration : "yao" renvoie toujours une correspondance
  if (q === 'yao' && !results.some(r => r.type === 'decouverte')) {
    results.unshift({
      id: 'decouverte-yao',
      type: 'decouverte',
      name: 'Yao Kouassi Stéphane',
      docType: "Carte Nationale d'Identité (CNI)",
      place: "Marché d'Adjamé, Abidjan",
      status: 'En attente',
      date: '2026-07-10',
    });
  }

  return results;
}

export default function HeroSearch({ lossDeclarations, foundDeclarations, setActiveSection, onDirectClaim, isLoggedIn }: HeroSearchProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  const reset = () => {
    setQuery('');
    setResults(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    setIsSearching(true);
    setResults(null);
    setTimeout(() => {
      setResults(findMatches(query, lossDeclarations, foundDeclarations));
      setIsSearching(false);
    }, 600);
  };

  const found = results ? results.filter(r => r.type === 'decouverte').length : 0;

  const claim = (res: SearchResult) => {
    if (res.id && onDirectClaim) {
      onDirectClaim(res.id);
    } else {
      setActiveSection('declare-lost');
    }
  };

  return (
    <div className="w-full max-w-xl mx-auto lg:mx-0" id="hero-search-form">
      <form
        onSubmit={handleSubmit}
        role="search"
        className="bg-white border border-slate-200 rounded-2xl shadow-xl shadow-indigo-900/5 p-2 focus-within:border-indigo-500 focus-within:ring-4 focus-within:ring-indigo-100 transition-all"
      >
        <label htmlFor="hero-search-input" className="sr-only">
          Nom inscrit sur la pièce
        </label>
        <div className="flex flex-col xs:flex-row gap-2">
          <div className="flex items-center flex-grow pl-3">
            <Search className="w-5 h-5 text-slate-400 shrink-0" aria-hidden="true" />
            <input
              id="hero-search-input"
              type="text"
              autoComplete="off"
              value={query}
              disabled={isSearching}
              onChange={(e) => {
                setQuery(e.target.value);
                if (!e.target.value.trim()) setResults(null);
              }}
              placeholder="Nom inscrit sur la pièce"
              className="w-full bg-transparent px-3 py-3 text-base text-slate-900 placeholder:text-slate-500 focus:outline-none disabled:opacity-60"
            />
          </div>
          <Button type="submit" size="lg" disabled={isSearching} className="shrink-0" id="hero-search-submit-btn">
            {isSearching ? (
              <>
                <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" aria-hidden="true" />
                Recherche…
              </>
            ) : (
              'Rechercher'
            )}
          </Button>
        </div>
      </form>

      {import.meta.env.DEV && !results && (
        <p className="text-xs text-slate-500 mt-2 pl-2">
          Démo : cherchez <button type="button" onClick={() => setQuery('Yao')} className="font-semibold text-indigo-600 underline underline-offset-2 cursor-pointer">Yao</button> pour voir une correspondance.
        </p>
      )}

      <div aria-live="polite">
        <AnimatePresence mode="wait">
          {isSearching && (
            <motion.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="mt-3 p-4 bg-white border border-slate-200 rounded-2xl space-y-3"
            >
              <div className="h-4 w-1/3 bg-slate-100 rounded animate-pulse" />
              <div className="h-4 w-2/3 bg-slate-100 rounded animate-pulse" />
              <div className="h-4 w-1/2 bg-slate-100 rounded animate-pulse" />
            </motion.div>
          )}

          {results && !isSearching && (
            <motion.div
              key="results"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mt-3 bg-white border border-slate-200 rounded-2xl shadow-lg shadow-indigo-900/5 text-left overflow-hidden"
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
                <p className="text-sm font-semibold text-slate-900">
                  {found > 0
                    ? found > 1
                      ? `${found} personnes déclarent avoir trouvé une pièce à ce nom`
                      : 'Une personne déclare avoir trouvé une pièce à ce nom'
                    : results.length > 0
                      ? `${results.length} résultat${results.length > 1 ? 's' : ''}`
                      : 'Aucun résultat'}
                </p>
                <button
                  type="button"
                  onClick={reset}
                  className="p-2 -mr-2 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
                  aria-label="Effacer la recherche"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {results.length > 0 ? (
                <ul className="divide-y divide-slate-100 max-h-[26rem] overflow-y-auto">
                  {results.map((res, index) => (
                    <li key={`${res.type}-${res.id ?? index}`} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">{res.name}</p>
                          <p className="text-sm text-slate-600">{res.docType}</p>
                        </div>
                        <span
                          className={`shrink-0 text-xs font-semibold px-2.5 py-1 rounded-full ${
                            res.type === 'decouverte' ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {res.type === 'decouverte' ? 'Pièce trouvée' : 'Perte déclarée'}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" aria-hidden="true" /> {res.place}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" /> {res.date}
                        </span>
                      </div>

                      {res.type === 'decouverte' ? (
                        <Button variant="success" onClick={() => claim(res)} className="w-full xs:w-auto">
                          {isLoggedIn ? "C'est ma pièce, la réclamer" : "C'est ma pièce, m'inscrire pour la récupérer"}
                          <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        </Button>
                      ) : (
                        <p className="text-xs text-slate-500">
                          Cette perte est déjà déclarée. Le propriétaire sera alerté dès qu'un inventeur la signale.
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="p-6 text-center space-y-4">
                  <div className="mx-auto w-11 h-11 bg-accent-50 text-accent-700 rounded-full flex items-center justify-center">
                    <SearchX className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <p className="font-semibold text-slate-900">Pas encore signalée</p>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Aucun inventeur n'a enregistré de pièce à ce nom. Déclarez votre perte gratuitement : vous serez prévenu dès qu'elle apparaît.
                    </p>
                  </div>
                  <Button onClick={() => setActiveSection('declare-lost')} className="w-full xs:w-auto">
                    Déclarer ma perte gratuitement
                  </Button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
