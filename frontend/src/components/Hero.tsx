import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ShieldCheck, Search, HelpCircle, FileText, UserCheck, Sparkles, Coins, Lock, CheckCircle, Star, AlertCircle, Clock } from 'lucide-react';
import { Role, DeclarationPerte, DeclarationDecouverte, Testimonial, User } from '../types';
import { DOCUMENT_CONFIGS } from '../data';

interface HeroProps {
  onTriggerAuth: (role: Role) => void;
  setActiveSection: (section: string) => void;
  lossDeclarations: DeclarationPerte[];
  foundDeclarations: DeclarationDecouverte[];
  testimonials: Testimonial[];
  currentUser?: User | null;
  onDirectClaim?: (foundDecId: string) => void;
}

export default function Hero({ onTriggerAuth, setActiveSection, lossDeclarations, foundDeclarations, testimonials, currentUser, onDirectClaim }: HeroProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{ id?: string; type: 'perte' | 'decouverte'; name: string; docType: string; place: string; status: string; date: string }[] | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [scanningLabel, setScanningLabel] = useState('');
  const [currentStepIndex, setCurrentStepIndex] = useState(0);

  const handleSearch = (query: string) => {
    if (!query.trim()) {
      setSearchResults(null);
      setHasSearched(false);
      return;
    }

    const q = query.toLowerCase().trim();
    const results: any[] = [];

    // Search loss declarations
    lossDeclarations.forEach(loss => {
      if (loss.ownerName.toLowerCase().includes(q)) {
        const docName = DOCUMENT_CONFIGS.find(d => d.id === loss.documentTypeId)?.name || loss.documentTypeId;
        results.push({
          type: 'perte',
          name: loss.ownerName,
          docType: docName,
          place: loss.lostPlace,
          status: loss.status,
          date: loss.lostDate
        });
      }
    });

    // Search found declarations
    foundDeclarations.forEach(found => {
      if (found.ownerName.toLowerCase().includes(q)) {
        const docName = DOCUMENT_CONFIGS.find(d => d.id === found.documentTypeId)?.name || found.documentTypeId;
        results.push({
          id: found.id,
          type: 'decouverte',
          name: found.ownerName,
          docType: docName,
          place: found.foundPlace,
          status: found.status,
          date: found.foundDate
        });
      }
    });

    // If query is "yao", ensure the demo results exist
    if (q === 'yao') {
      if (!results.some(r => r.name.toLowerCase().includes('yao') && r.type === 'perte')) {
        results.push({
          type: 'perte',
          name: 'Yao Kouassi Stéphane',
          docType: "Carte Nationale d'Identité (CNI)",
          place: 'Abidjan, Plateau',
          status: 'En recherche',
          date: '2026-07-01'
        });
      }
      if (!results.some(r => r.name.toLowerCase().includes('yao') && r.type === 'decouverte')) {
        results.push({
          id: 'decouverte-yao',
          type: 'decouverte',
          name: 'Yao Kouassi Stéphane',
          docType: "Carte Nationale d'Identité (CNI)",
          place: "Marché d'Adjamé, Abidjan",
          status: 'En attente',
          date: '2026-07-10'
        });
      }
    }

    setSearchResults(results);
    setHasSearched(true);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    setHasSearched(true);
    setSearchResults(null);

    const steps = [
      "Connexion au registre d'indexation...",
      "Analyse de la base de données KLATA...",
      "Comparaison phonétique (Nom complet)...",
      "Vérification des correspondances Perdant <-> Inventeur...",
      "Traitement des métadonnées géographiques...",
      "Chargement sécurisé des résultats..."
    ];

    let step = 0;
    setCurrentStepIndex(0);
    setScanningLabel(steps[0]);

    const stepInterval = setInterval(() => {
      step++;
      if (step < steps.length) {
        setCurrentStepIndex(step);
        setScanningLabel(steps[step]);
      } else {
        clearInterval(stepInterval);
        handleSearch(searchQuery);
        setIsSearching(false);
      }
    }, 280);
  };

  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-b from-slate-50 to-white pt-10 pb-16 md:pt-16 md:pb-24" id="hero-banner">
      {/* Decorative Background Glows */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-indigo-200/30 rounded-full filter blur-3xl -z-10" />
      <div className="absolute bottom-10 right-10 w-96 h-96 bg-amber-100/40 rounded-full filter blur-3xl -z-10" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          
          {/* Left Column: Text & CTAs */}
          <div className="lg:col-span-7 space-y-8 text-center lg:text-left">
            
            <div className="flex flex-wrap items-center gap-2 justify-center lg:justify-start">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-indigo-50 border border-indigo-200 rounded-full text-indigo-700 text-xs font-bold uppercase tracking-wider shadow-sm">
                <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
                Plateforme Institutionnelle Citoyenne
              </div>
            </div>

            <h1 className="text-4xl sm:text-5xl md:text-6xl font-black text-slate-900 tracking-tight leading-[1.08]">
              Égarez moins, <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 to-indigo-800">
                Restituez plus.
              </span>
            </h1>

            <p className="text-lg text-slate-600 max-w-2xl mx-auto lg:mx-0 font-medium leading-relaxed">
              KLATA connecte en toute sécurité le <strong className="text-slate-800 font-semibold">Perdant</strong> et l'<strong className="text-slate-800 font-semibold">Inventeur</strong> de documents officiels perdus. Notre système de séquestre financier garantit une récompense équitable et élimine tout risque d'arnaque.
            </p>

            {/* Quick Matching search within the hero banner */}
            <div className="max-w-md mx-auto lg:mx-0 relative" id="hero-search-form">
              <form onSubmit={handleSearchSubmit} className="flex p-1.5 bg-white border border-slate-200 rounded-2xl shadow-lg focus-within:ring-2 focus-within:ring-indigo-500 focus-within:border-indigo-500 transition-all">
                <div className="relative flex-grow flex items-center pl-3">
                  <Search className="w-5 h-5 text-slate-400 mr-2 shrink-0" />
                  <input
                    type="text"
                    value={searchQuery}
                    disabled={isSearching}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSearchQuery(val);
                      if (!val.trim()) {
                        setSearchResults(null);
                        setHasSearched(false);
                      }
                    }}
                    placeholder="Entrez le nom écrit sur la pièce..."
                    className="w-full bg-transparent py-2.5 text-sm text-slate-800 focus:outline-none placeholder:text-slate-400 font-medium disabled:opacity-50"
                    id="hero-search-input"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isSearching}
                  className={`px-5 py-2.5 text-white font-semibold text-xs rounded-xl transition-all cursor-pointer relative overflow-hidden flex items-center gap-1.5 ${
                    isSearching 
                      ? 'bg-slate-800 cursor-not-allowed shadow-inner' 
                      : 'bg-indigo-600 hover:bg-indigo-700 active:scale-95 shadow-md shadow-indigo-100'
                  }`}
                  id="hero-search-submit-btn"
                >
                  {isSearching ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
                      Fouille...
                    </>
                  ) : (
                    <>
                      Rechercher
                    </>
                  )}

                  {/* Shimmer overlay when searching */}
                  {isSearching && (
                    <motion.div
                      className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent"
                      initial={{ left: "-100%" }}
                      animate={{ left: "100%" }}
                      transition={{ repeat: Infinity, duration: 1.2, ease: "linear" }}
                    />
                  )}
                </button>
              </form>
              <p className="text-[11px] text-slate-400 mt-2 text-left pl-2">
                Essayez de chercher <strong className="text-slate-500 font-bold">"Yao"</strong> pour voir une correspondance simulée !
              </p>

              {/* Dynamic search results panel */}
              {hasSearched && (
                <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-slate-200 rounded-2xl shadow-xl z-20 overflow-hidden text-left max-h-96 overflow-y-auto">
                  <div className="p-3 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Résultats de recherche</span>
                    <button
                      type="button"
                      disabled={isSearching}
                      onClick={() => {
                        setHasSearched(false);
                        setSearchQuery('');
                      }}
                      className="text-[10px] font-bold text-indigo-600 hover:underline disabled:opacity-30"
                    >
                      Effacer
                    </button>
                  </div>

                  {isSearching ? (
                    <div className="p-6 text-slate-700 bg-slate-900 font-mono text-xs space-y-4">
                      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                        <span className="text-amber-400 font-bold flex items-center gap-1.5 uppercase tracking-wider text-[10px]">
                          <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
                          Fouille active dans la base KLATA
                        </span>
                        <span className="text-slate-500 text-[9px]">KLATA-DB v2.4</span>
                      </div>
                      
                      {/* Visual database representation */}
                      <div className="flex justify-center items-center gap-3 py-4 text-slate-400">
                        <div className="relative">
                          {/* database disks stacking */}
                          <div className="space-y-1">
                            <div className="w-8 h-3 border border-indigo-500/60 rounded-full bg-slate-800/80 flex items-center justify-center relative overflow-hidden">
                              <div className="absolute inset-x-0 h-[1px] bg-indigo-400/80 animate-bounce" />
                            </div>
                            <div className="w-8 h-3 border border-indigo-600/50 rounded-full bg-slate-800/80 flex items-center justify-center relative overflow-hidden">
                              <div className="absolute inset-x-0 h-[1px] bg-indigo-400/80 animate-bounce" />
                            </div>
                            <div className="w-8 h-3 border border-indigo-700/40 rounded-full bg-slate-800/80 flex items-center justify-center relative overflow-hidden">
                              <div className="absolute inset-x-0 h-[1px] bg-indigo-400/80 animate-bounce" />
                            </div>
                          </div>
                        </div>
                        <div className="text-left space-y-1 select-none flex-1 pl-3">
                          <div className="text-indigo-400 font-bold text-[11px] uppercase">
                            Statut : {scanningLabel}
                          </div>
                          <div className="text-slate-500 text-[10px] flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            Indexation de {lossDeclarations.length + foundDeclarations.length} entrées actives
                          </div>
                        </div>
                      </div>

                      {/* ProgressBar */}
                      <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                        <motion.div
                          initial={{ width: "0%" }}
                          animate={{ width: `${(currentStepIndex + 1) * 16.6}%` }}
                          transition={{ duration: 0.2 }}
                          className="bg-gradient-to-r from-indigo-500 to-indigo-400 h-full shadow-[0_0_8px_rgba(99,102,241,0.5)]"
                        />
                      </div>
                      
                      {/* Real-time scanning log trail */}
                      <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 text-[10px] text-slate-400 max-h-24 overflow-hidden space-y-1">
                        <div className="text-indigo-400 font-bold">Log de transactions :</div>
                        <div className="opacity-40">&gt; Query matches for: "{searchQuery}"</div>
                        <div className="opacity-75 font-semibold text-slate-300">&gt; Étape {currentStepIndex + 1}/6: {scanningLabel}</div>
                        <div className="text-emerald-500 font-semibold animate-pulse">&gt; Recherche en cours... [EN COURS]</div>
                      </div>
                    </div>
                  ) : searchResults && searchResults.length > 0 ? (
                    <div>
                      {/* Top banner summarizing availability */}
                      {searchResults.some(res => res.type === 'decouverte') ? (
                        <div className="p-3.5 bg-emerald-50 border-b border-emerald-100 text-xs text-emerald-800 font-medium">
                          <p className="font-bold flex items-center gap-1 text-emerald-900">
                            <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                            Votre pièce est disponible sur le site !
                          </p>
                          <p className="text-[11px] text-emerald-700/95 mt-1 leading-relaxed">
                            Un inventeur l'a retrouvée et l'a enregistrée. Cliquez sur <strong>"Prendre contact"</strong> ci-dessous pour lancer la procédure de restitution sécurisée.
                          </p>
                        </div>
                      ) : (
                        <div className="p-3.5 bg-amber-50/80 border-b border-amber-100 text-xs text-amber-800 font-medium">
                          <p className="font-bold flex items-center gap-1 text-amber-900">
                            <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                            Pièce non disponible sur le site pour l'instant
                          </p>
                          <p className="text-[11px] text-amber-700/95 mt-1 leading-relaxed">
                            Cette pièce est enregistrée comme perdue, mais aucun inventeur ne l'a encore signalée comme retrouvée. <strong>Nous vous invitons à revenir régulièrement dans les jours à venir</strong> pour vérifier s'il y a du nouveau !
                          </p>
                        </div>
                      )}

                      <div className="divide-y divide-slate-100 text-left">
                        {searchResults.map((res, idx) => (
                          <div key={idx} className="p-4 hover:bg-slate-50/50 transition-colors">
                            <div className="flex justify-between items-start">
                              <div>
                                <strong className="text-slate-800 text-sm block">{res.name}</strong>
                                <span className="text-xs text-slate-500 font-medium block mt-0.5">{res.docType}</span>
                                <span className="text-[10px] text-slate-400 block mt-1">Lieu : {res.place} • {res.date}</span>
                              </div>
                              <div className="text-right">
                                <span className={`inline-block text-[9px] font-bold px-2 py-0.5 rounded-full ${
                                  res.type === 'perte' ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                                }`}>
                                  {res.type === 'perte' ? 'Perdu' : 'Trouvé'}
                                </span>
                                {res.type === 'perte' ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onTriggerAuth('INVENTEUR');
                                      setActiveSection('declare');
                                    }}
                                    className="block text-[10px] font-bold text-indigo-600 hover:underline mt-2 cursor-pointer ml-auto"
                                  >
                                    Prendre contact
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onTriggerAuth('PERDANT');
                                      setActiveSection('declare');
                                    }}
                                    className="block text-[10px] font-bold text-indigo-600 hover:underline mt-2 cursor-pointer ml-auto"
                                  >
                                    Déclarer perte classique
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Direct Claim highlight panel for found declarations */}
                            {res.type === 'decouverte' && onDirectClaim && res.id && (
                              <div className="mt-3 bg-emerald-50/70 p-3.5 rounded-2xl border border-emerald-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                                <div className="space-y-0.5">
                                  <p className="text-[11px] font-black text-emerald-950 flex items-center gap-1">
                                    <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                    Correspondance Directe Recommandée
                                  </p>
                                  <p className="text-[10px] text-emerald-700 leading-normal font-medium">
                                    Évitez la saisie fastidieuse d'un formulaire de déclaration. Reliez directement cette pièce trouvée par l'inventeur à votre profil en 1 clic !
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onDirectClaim(res.id!)}
                                  className="w-full sm:w-auto shrink-0 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-black text-[11px] px-4 py-2.5 rounded-xl shadow-md hover:shadow-emerald-200 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                  <UserCheck className="w-3.5 h-3.5" />
                                  Lancer la correspondance
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="p-5 text-center text-slate-600 text-xs space-y-3">
                      <div className="mx-auto w-10 h-10 bg-amber-50 text-amber-600 rounded-full flex items-center justify-center">
                        <AlertCircle className="w-5 h-5" />
                      </div>
                      <div className="space-y-1">
                        <p className="font-black text-slate-800 text-sm">Votre pièce n'est pas disponible sur le site</p>
                        <p className="text-[11px] text-slate-500 leading-relaxed">
                          Aucun inventeur n'a encore enregistré de document correspondant à ce nom. Nous vous invitons instamment à <strong>revenir régulièrement dans les jours à venir</strong> car de nouvelles pièces sont trouvées et enregistrées chaque jour.
                        </p>
                      </div>
                      <div className="pt-2 flex flex-col sm:flex-row gap-2 justify-center">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSection('declare');
                            setHasSearched(false);
                          }}
                          className="px-4 py-2 bg-rose-500 hover:bg-rose-600 text-white font-bold rounded-xl transition-all text-[11px] cursor-pointer"
                        >
                          Déclarer ma perte gratuitement
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setHasSearched(false);
                            setSearchQuery('');
                          }}
                          className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition-all text-[11px] cursor-pointer"
                        >
                          Fermer
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Main Action Callouts */}
            <div className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start">
              <button
                onClick={() => {
                  setActiveSection('declare');
                }}
                className="flex-1 max-w-[240px] px-6 py-4 bg-rose-500 hover:bg-rose-600 hover:shadow-lg hover:shadow-rose-100 text-white font-bold rounded-2xl text-base transition-all flex items-center justify-center gap-2 cursor-pointer"
                id="hero-lost-btn"
              >
                <span>J'ai perdu un document</span>
              </button>
              <button
                onClick={() => {
                  onTriggerAuth('INVENTEUR');
                }}
                className="flex-1 max-w-[240px] px-6 py-4 bg-emerald-600 hover:bg-emerald-700 hover:shadow-lg hover:shadow-emerald-100 text-white font-bold rounded-2xl text-base transition-all flex items-center justify-center gap-2 cursor-pointer"
                id="hero-found-btn"
              >
                <span>J'ai trouvé un document</span>
              </button>
            </div>



            {/* Security Badges */}
            <div className="pt-6 border-t border-slate-100 grid grid-cols-3 gap-2 max-w-lg mx-auto lg:mx-0">
              <div className="flex flex-col items-center lg:items-start text-center lg:text-left space-y-1">
                <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  Sécurisé
                </span>
                <span className="text-[10px] text-slate-500">Par une Plateforme régulière</span>
              </div>
              <div className="flex flex-col items-center lg:items-start text-center lg:text-left space-y-1 border-x border-slate-100 px-3">
                <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <UserCheck className="w-4 h-4 text-indigo-500" />
                  100% Vérifié
                </span>
                <span className="text-[10px] text-slate-500">Membres certifiés par OTP</span>
              </div>
              <div className="flex flex-col items-center lg:items-start text-center lg:text-left space-y-1">
                <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Coins className="w-4 h-4 text-amber-500" />
                  Récompense
                </span>
                <span className="text-[10px] text-slate-500">Versement sous 24h</span>
              </div>
            </div>

          </div>

          {/* Right Column: Premium Interactive CSS Graphic representation of KLATA Escrow Matching */}
          <div className="lg:col-span-5 relative" id="hero-interactive-graphic">
            <div className="relative mx-auto max-w-[340px] md:max-w-md p-6 bg-white border border-slate-200/80 rounded-3xl shadow-2xl space-y-6">
              
              <div className="absolute -top-3 -right-3 px-3 py-1 bg-amber-500 text-white rounded-full text-[10px] font-black uppercase tracking-wider shadow-md shadow-amber-200 flex items-center gap-1">
                <Lock className="w-3 h-3" /> Séquestre actif
              </div>

              <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
                <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="font-extrabold text-indigo-950 text-sm">Système de Garantie KLATA</h4>
                  <p className="text-xs text-slate-400">Suivi d'un transfert sécurisé</p>
                </div>
              </div>

              {/* Step 1: Loss & Reward */}
              <div className="space-y-4">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-bold text-rose-500 flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                    Déclaration Perte (Perdant)
                  </span>
                  <span className="font-mono text-slate-400">Match CNI #148</span>
                </div>

                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-xs font-bold text-indigo-600 font-mono">
                      MD
                    </div>
                    <div>
                      <h5 className="text-xs font-bold text-slate-800">Yao Kouassi Stéphane</h5>
                      <p className="text-[10px] text-slate-400">CNI • Abidjan, Côte d'Ivoire</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-extrabold text-indigo-600 font-mono">5 000 FCFA</span>
                    <p className="text-[9px] text-emerald-600 font-medium">Récompense bloquée</p>
                  </div>
                </div>
              </div>

              {/* Transfer arrow visual */}
              <div className="flex justify-center my-1 relative">
                <div className="h-10 w-0.5 bg-dashed bg-gradient-to-b from-indigo-500 to-emerald-500 border-l border-slate-200" />
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-7 h-7 bg-indigo-600 text-white rounded-full flex items-center justify-center text-xs font-bold shadow-lg">
                  SC
                </div>
              </div>

              {/* Step 2: Found & Verification */}
              <div className="space-y-3">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-bold text-emerald-600 flex items-center gap-1">
                    <CheckCircle className="w-3.5 h-3.5 text-emerald-500" />
                    Restitution Validée (Inventeur)
                  </span>
                  <span className="text-xs text-slate-500 font-medium">Lieu de RDV convenu</span>
                </div>

                <div className="p-3 bg-emerald-50/50 rounded-2xl border border-emerald-100/50 space-y-2">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-600">Part de l'inventeur (90%)</span>
                    <strong className="text-emerald-700 font-mono">4 500 FCFA</strong>
                  </div>
                  <div className="flex justify-between items-center text-xs border-t border-emerald-100 pt-1.5">
                    <span className="text-slate-400">Commission KLATA</span>
                    <span className="text-slate-500 font-mono">500 FCFA</span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 text-center">
                <span className="text-[10px] text-slate-400 font-medium">
                  Fonds libérés immédiatement par code OTP unique à la remise physique
                </span>
              </div>

            </div>
          </div>

        </div>
      </div>
    </section>

    {/* Section Témoignages */}
    <section className="py-16 bg-white border-t border-slate-100" id="testimonials-section">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto space-y-4 mb-12">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-50 border border-amber-200 rounded-full text-amber-700 text-xs font-bold uppercase tracking-wider">
            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 animate-pulse" />
            Témoignages de confiance
          </div>
          <h2 className="text-3xl font-black text-slate-900 tracking-tight">
            Ils nous ont fait <span className="text-indigo-600">confiance</span>
          </h2>
          <p className="text-slate-600 font-medium">
            Découvrez les retours d'expérience authentiques des inventeurs et propriétaires de documents qui ont utilisé KLATA.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {testimonials.map((testi) => (
            <div key={testi.id} className="bg-slate-50/50 p-6 rounded-3xl border border-slate-100/80 shadow-sm flex flex-col justify-between hover:shadow-md hover:border-indigo-100 transition-all text-left space-y-6">
              <div className="space-y-4">
                {/* Rating stars */}
                <div className="flex gap-1">
                  {[...Array(testi.rating)].map((_, i) => (
                    <Star key={i} className="w-4 h-4 text-amber-400 fill-amber-400" />
                  ))}
                </div>
                
                {/* Content text */}
                <p className="text-xs text-slate-600 italic leading-relaxed font-semibold">
                  "{testi.content}"
                </p>
              </div>

              {/* Author info */}
              <div className="flex items-center gap-3 pt-4 border-t border-slate-100">
                <img
                  src={testi.avatarUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${testi.name}`}
                  alt={testi.name}
                  className="w-10 h-10 rounded-full object-cover bg-white border border-slate-200"
                  referrerPolicy="no-referrer"
                />
                <div className="flex-1 min-w-0">
                  <h4 className="text-xs font-bold text-slate-800 truncate">{testi.name}</h4>
                  <div className="flex items-center gap-1 mt-0.5">
                    <span className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded ${
                      testi.role === 'INVENTEUR' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                    }`}>
                      {testi.role === 'INVENTEUR' ? 'Inventeur' : 'Propriétaire'}
                    </span>
                    <span className="text-[9px] text-slate-400">• {testi.documentName}</span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  </>
  );
}
