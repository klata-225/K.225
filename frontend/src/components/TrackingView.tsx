import React, { useState } from 'react';
import { Search, ShieldCheck, MapPin, Calendar, Compass, ArrowRight, UserCheck, AlertCircle, FileText, Sparkles, RefreshCw } from 'lucide-react';
import { User } from '../types';
import { chercherPieces, MESSAGE_DETAILS_MASQUES, PieceTrouvee } from '../api/recherche';
import { documents } from '../api/klata';
import { ApiSuivi } from '../api/types';
import { telephoneApi } from '../api/conversion';
import { DOCUMENT_CONFIGS } from '../data';

interface TrackingViewProps {
  onTriggerAuth: (mode?: 'login' | 'register') => void;
  setActiveSection: (section: string) => void;
  currentUser: User | null;
  onDirectClaim: (foundDecId: string, documentTypeId: string) => void;
}

export default function TrackingView({
  onTriggerAuth,
  setActiveSection,
  currentUser,
  onDirectClaim
}: TrackingViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PieceTrouvee[] | null>(null);
  /** Lieu et date non communiqués (visiteur) : message du backend à la place */
  const [hiddenDetails, setHiddenDetails] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState('');

  const [searchType, setSearchType] = useState<string | undefined>(undefined);

  // Suivi d'une déclaration sans compte : numéro de suivi et téléphone
  const [trackRef, setTrackRef] = useState('');
  const [trackPhone, setTrackPhone] = useState('');
  const [trackResult, setTrackResult] = useState<ApiSuivi | null>(null);
  const [trackError, setTrackError] = useState('');
  const [tracking, setTracking] = useState(false);

  const track = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackRef.trim() || !trackPhone.trim()) return;
    setTracking(true);
    setTrackError('');
    setTrackResult(null);
    try {
      setTrackResult(await documents.suivi(trackRef.trim(), telephoneApi(trackPhone)));
    } catch (erreur) {
      setTrackError(erreur instanceof Error ? erreur.message : 'Suivi impossible.');
    } finally {
      setTracking(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void search();
  };

  const search = async (type?: string) => {
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    setHasSearched(true);
    setSearchResults(null);
    setSearchError('');
    setSearchType(type);
    try {
      const resultat = await chercherPieces(searchQuery, type);
      setSearchResults(resultat.pieces);
      setHiddenDetails(resultat.detailsMasques ? resultat.message || MESSAGE_DETAILS_MASQUES : '');
    } catch (erreur) {
      setSearchError(erreur instanceof Error ? erreur.message : 'La recherche a échoué.');
      setHasSearched(false);
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-10 space-y-10 text-left" id="tracking-view-container">
      {/* Visual Header */}
      <div className="text-center space-y-3">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-50 border border-amber-200 text-amber-800 text-xs font-black rounded-full uppercase tracking-wider">
          <Compass className="w-3.5 h-3.5 text-amber-600 animate-spin-slow" />
          Suivi de Documents & Correspondance
        </div>
        <h1 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
          Où est mon document perdu ?
        </h1>
        <p className="text-sm text-slate-500 max-w-lg mx-auto font-medium">
          Recherchez directement parmi les pièces d'identité officielles retrouvées par nos inventeurs ou suivez l'avancement de votre dossier déclaré.
        </p>
      </div>

      {/* Grid: Search block & Side panel */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        
        {/* Left column: Quick Search Panel */}
        <div className="md:col-span-2 space-y-6">
          <div className="bg-white rounded-3xl border border-slate-150 p-6 shadow-sm space-y-6">
            <div>
              <h3 className="text-base font-black text-slate-800 uppercase tracking-wide">
                1. Rechercher une pièce trouvée
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                Saisissez le nom complet écrit sur la pièce (nom et prénoms)
              </p>
            </div>

            <form onSubmit={handleSearchSubmit} className="relative flex items-center">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ex: Yao Kouassi Stéphane..."
                className="w-full text-sm pl-11 pr-32 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-1 focus:ring-indigo-500 focus:bg-white outline-none font-bold text-slate-800 placeholder-slate-400 transition-all"
              />
              <Search className="absolute left-4 w-5 h-5 text-slate-400" />
              <button
                type="submit"
                disabled={isSearching}
                className="absolute right-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white text-xs font-black rounded-xl shadow-sm transition-colors cursor-pointer"
              >
                {isSearching ? 'Analyse...' : 'Rechercher'}
              </button>
            </form>

            {isSearching && (
              <div className="p-6 bg-slate-50 rounded-2xl border border-slate-150 flex justify-center items-center gap-3" role="status">
                <RefreshCw className="w-5 h-5 text-indigo-600 animate-spin" />
                <span className="text-xs font-black text-indigo-950 uppercase tracking-wider">Recherche en cours</span>
              </div>
            )}

            {searchError && (
              <p className="text-sm text-rose-700" role="alert">
                {searchError}
              </p>
            )}

            {/* Search Results list */}
            {hasSearched && !isSearching && searchResults !== null && (
              <div className="space-y-4">
                <div className="flex justify-between items-center border-b border-slate-100 pb-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Résultats de l'enquête
                  </span>
                  <span className="bg-indigo-100 text-indigo-700 text-[9px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                    {searchResults.length} {searchResults.length > 1 ? 'concordances' : 'concordance'}
                  </span>
                </div>

                {searchResults.length > 0 && hiddenDetails && (
                  <p className="text-sm text-slate-600" id="tracking-hidden-details">
                    {hiddenDetails}
                  </p>
                )}

                {searchResults.length > 0 ? (
                  <div className="space-y-3">
                    {searchResults.map((res, idx) => (
                      <div
                        key={`${res.id}-${idx}`}
                        className="p-4 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-emerald-50/40 border-emerald-150 hover:border-emerald-300 shadow-sm"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <strong className="text-sm font-bold text-slate-800">{searchQuery.trim()}</strong>
                            <span className="text-[8px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider bg-emerald-100 text-emerald-800">
                              Retrouvée par inventeur
                            </span>
                            {res.approximate && (
                              <span className="text-[8px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider bg-amber-100 text-amber-800">
                                Nom proche
                              </span>
                            )}
                          </div>
                          
                          <div className="text-xs font-semibold text-slate-600">
                            Type : <span className="text-slate-800 font-bold">{res.docName}</span>
                          </div>

                          {(res.place || res.date) && (
                            <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-500 font-medium">
                              {res.place && (
                                <span className="flex items-center gap-0.5">
                                  <MapPin className="w-3 h-3 text-slate-400" aria-hidden="true" />
                                  {res.place}
                                </span>
                              )}
                              {res.date && (
                                <span className="flex items-center gap-0.5">
                                  <Calendar className="w-3 h-3 text-slate-400" aria-hidden="true" />
                                  Le {res.date}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {(
                          <button
                            type="button"
                            onClick={() => onDirectClaim(res.id, res.documentTypeId)}
                            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase rounded-xl shadow-sm hover:shadow-md transition-all cursor-pointer text-center flex items-center justify-center gap-1 shrink-0 self-start sm:self-center"
                          >
                            <Sparkles className="w-3.5 h-3.5 text-white animate-pulse" />
                            Récupérer (Match 1-Clic)
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 space-y-3 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                    <AlertCircle className="w-8 h-8 text-amber-500 mx-auto" />
                    <div>
                      <p className="text-sm font-bold text-slate-800">Aucun résultat exact trouvé</p>
                      <p className="text-xs text-slate-500 max-w-sm mx-auto">
                        Cette pièce n'a peut-être pas encore été trouvée ou enregistrée. Créez une alerte de perte pour être notifié dès qu'un inventeur la dépose.
                      </p>
                    </div>
                    {!searchType && (
                      <div className="flex flex-wrap justify-center gap-2 px-4">
                        <p className="w-full text-xs text-slate-500">Précisez le document pour accepter les petites fautes :</p>
                        {DOCUMENT_CONFIGS.map(d => (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => void search(d.id)}
                            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:border-indigo-300 cursor-pointer"
                          >
                            {d.name}
                          </button>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveSection('declare-lost')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black rounded-xl uppercase tracking-wider cursor-pointer"
                    >
                      Déclarer ma perte
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right column: Action Side Panel */}
        <div className="space-y-6">
          {/* Tracking panel */}
          <div className="bg-white rounded-3xl border border-slate-150 p-6 shadow-sm space-y-6">
            <div>
              <h3 className="text-base font-black text-slate-800 uppercase tracking-wide">
                2. Suivre un dossier
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                Vous avez déjà déclaré un document égaré ?
              </p>
            </div>

            <form onSubmit={track} className="space-y-2" id="tracking-form">
              <label htmlFor="track-ref" className="block text-xs font-bold text-slate-700">Numéro de suivi</label>
              <input
                id="track-ref"
                value={trackRef}
                onChange={e => setTrackRef(e.target.value.toUpperCase())}
                placeholder="PER-XXXXXX"
                autoComplete="off"
                className="w-full text-sm px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono"
              />
              <label htmlFor="track-phone" className="block text-xs font-bold text-slate-700">Téléphone laissé à la déclaration</label>
              <input
                id="track-phone"
                inputMode="tel"
                value={trackPhone}
                onChange={e => setTrackPhone(e.target.value)}
                placeholder="07 01 02 03 04"
                className="w-full text-sm px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono"
              />
              <button
                type="submit"
                disabled={tracking}
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase rounded-xl cursor-pointer disabled:opacity-60"
              >
                {tracking ? 'Recherche…' : 'Suivre ma déclaration'}
              </button>
              {trackError && (
                <p className="text-xs text-rose-700" role="alert">
                  {trackError}
                </p>
              )}
              {trackResult && (
                <div className="p-3 bg-emerald-50 border border-emerald-100 rounded-xl text-xs text-emerald-900 space-y-1" role="status">
                  <p className="font-bold">{trackResult.statut_libelle}</p>
                  <p>Perte du {new Date(trackResult.date_perte).toLocaleDateString('fr-FR')}, déclarée le {new Date(trackResult.declaree_le).toLocaleDateString('fr-FR')}.</p>
                  {trackResult.pieces_correspondantes > 0 && (
                    <p className="font-bold">
                      {trackResult.pieces_correspondantes > 1
                        ? `${trackResult.pieces_correspondantes} pièces trouvées correspondent à votre déclaration.`
                        : 'Une pièce trouvée correspond à votre déclaration.'}
                    </p>
                  )}
                  {!trackResult.compte_cree && (
                    <p>Créez votre compte avec ce numéro pour réclamer une pièce dès qu'elle est retrouvée.</p>
                  )}
                </div>
              )}
            </form>

            <p className="text-xs text-slate-500 leading-relaxed font-medium">
              Connectez-vous à votre espace sécurisé en saisissant votre numéro de téléphone afin de vérifier l'état d'avancement, consulter les correspondances d'inventeurs ou procéder à l'arbitrage.
            </p>

            {currentUser ? (
              <button
                type="button"
                onClick={() => setActiveSection('space')}
                className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase rounded-2xl transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                <UserCheck className="w-4 h-4" />
                Aller au tableau de bord
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onTriggerAuth('login')}
                className="w-full py-3 bg-slate-900 hover:bg-slate-950 text-white text-xs font-black uppercase rounded-2xl transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                S'identifier par SMS
                <ArrowRight className="w-4 h-4 text-indigo-400" />
              </button>
            )}

            <div className="p-3 bg-indigo-50 border border-indigo-100 rounded-xl flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
              <p className="text-[10px] text-indigo-900 leading-normal font-semibold">
                La vérification d'identité par SMS (OTP) est obligatoire et gratuite. Elle protège vos données personnelles contre l'usurpation d'identité.
              </p>
            </div>
          </div>

          {/* Prompt card */}
          <div className="bg-gradient-to-br from-indigo-900 to-slate-900 text-white rounded-3xl p-6 shadow-md space-y-4">
            <span className="text-[9px] font-extrabold uppercase tracking-widest text-indigo-400 block">
              Garantie Séquestre
            </span>
            <p className="text-xs text-slate-300 leading-relaxed font-medium">
              Chez KLATA, l'argent de votre récompense est consigné en toute sécurité chez notre partenaire financier. L'inventeur ne la reçoit qu'au commissariat après vérification physique de votre pièce.
            </p>
          </div>
        </div>

      </div>
    </div>
  );
}
