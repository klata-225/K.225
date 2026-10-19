import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Search, MapPin, CalendarDays, X, SearchX, ArrowRight } from 'lucide-react';
import Button from '../ui/Button';
import { chercherPieces, MESSAGE_DETAILS_MASQUES, PieceTrouvee } from '../../api/recherche';
import { DOCUMENT_CONFIGS } from '../../data';

interface HeroSearchProps {
  /** Sans compte, réclamer une pièce commence par l'inscription */
  isLoggedIn?: boolean;
  setActiveSection: (section: string) => void;
  onDirectClaim?: (foundDecId: string, documentTypeId: string) => void;
}

export default function HeroSearch({ setActiveSection, onDirectClaim, isLoggedIn }: HeroSearchProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PieceTrouvee[] | null>(null);
  /** Lieu et date non communiqués (visiteur) : message du backend à la place */
  const [hiddenDetails, setHiddenDetails] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState('');

  const reset = () => {
    setQuery('');
    setResults(null);
  };

  /** Type choisi pour élargir la recherche (tolère une petite faute dans le nom) */
  const [searchType, setSearchType] = useState<string | undefined>(undefined);

  const search = async (type?: string) => {
    if (!query.trim()) return;
    setIsSearching(true);
    setResults(null);
    setError('');
    setSearchType(type);
    try {
      const resultat = await chercherPieces(query, type);
      setResults(resultat.pieces);
      setHiddenDetails(resultat.detailsMasques ? resultat.message || MESSAGE_DETAILS_MASQUES : '');
    } catch (erreur) {
      setError(erreur instanceof Error ? erreur.message : 'La recherche a échoué.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void search();
  };

  const found = results ? results.length : 0;

  const claim = (res: PieceTrouvee) => {
    if (onDirectClaim) onDirectClaim(res.id, res.documentTypeId);
    else setActiveSection('declare-lost');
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

      {error && (
        <p className="text-sm text-rose-700 mt-2 pl-2" role="alert">
          {error}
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

              {results.length > 0 && hiddenDetails && (
                <p className="px-4 pt-3 text-sm text-slate-600" id="search-hidden-details">
                  {hiddenDetails}
                </p>
              )}

              {results.length > 0 ? (
                <ul className="divide-y divide-slate-100 max-h-[26rem] overflow-y-auto">
                  {results.map((res, index) => (
                    <li key={`${res.id}-${index}`} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">{query.trim()}</p>
                          {res.approximate && (
                            <p className="text-xs font-medium text-amber-700">Nom proche : vérifiez qu'il s'agit bien de vous</p>
                          )}
                          <p className="text-sm text-slate-600">{res.docName}</p>
                        </div>
                        <span className="shrink-0 text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800">
                          Pièce trouvée
                        </span>
                      </div>

                      {(res.place || res.date) && (
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                          {res.place && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5" aria-hidden="true" /> {res.place}
                            </span>
                          )}
                          {res.date && (
                            <span className="inline-flex items-center gap-1">
                              <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" /> {res.date}
                            </span>
                          )}
                        </div>
                      )}

                      <Button variant="success" onClick={() => claim(res)} className="w-full xs:w-auto">
                        {isLoggedIn ? "C'est ma pièce, la réclamer" : "C'est ma pièce, m'inscrire pour la récupérer"}
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </Button>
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
                  {!searchType && (
                    <div className="space-y-2">
                      <p className="text-sm text-slate-600">Précisez le document pour une recherche plus large (petites fautes acceptées) :</p>
                      <div className="flex flex-wrap justify-center gap-2">
                        {DOCUMENT_CONFIGS.map(d => (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => void search(d.id)}
                            className="min-h-11 px-3 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:border-indigo-300 cursor-pointer"
                          >
                            {d.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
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
