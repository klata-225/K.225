import React, { useState } from 'react';
import { Shield, Lock, Eye, EyeOff, User, Building, BadgeCheck, HelpCircle, ArrowLeft } from 'lucide-react';

interface AgentInfo {
  name: string;
  matricule: string;
  grade: string;
  station: string;
}

interface CommissariatLoginProps {
  onLoginSuccess: (agent: AgentInfo) => void;
  onBackToHome?: () => void;
}

export default function CommissariatLogin({ onLoginSuccess, onBackToHome }: CommissariatLoginProps) {
  const [matricule, setMatricule] = useState('');
  const [name, setName] = useState('');
  const [grade, setGrade] = useState('Officier de Police');
  const [station, setStation] = useState('12ème Arrondissement - Cocody (Deux Plateaux)');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const GRADES = [
    'Commissaire Principal',
    'Commissaire de Police',
    'Officier de Police',
    'Lieutenant de Police',
    'Sergent-Chef de Police',
    'Sergent de Police'
  ];

  const COMMISSARIATS = [
    '12ème Arrondissement - Cocody (Deux Plateaux)',
    '1er Arrondissement - Plateau (Abidjan Centre)',
    '4ème Arrondissement - Zone 4 (Marcory)',
    '8ème Arrondissement - Cocody (Cité Rouge)',
    '30ème Arrondissement - Yopougon (Attié)',
    'Commissariat de Police de l\'Aéroport (Port-Bouët)',
    'Commissariat Central de Bouaké',
    'Commissariat Central de Yamoussoukro'
  ];

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!matricule.trim()) {
      setError('Veuillez saisir votre matricule de police.');
      return;
    }

    if (!name.trim()) {
      setError('Veuillez renseigner votre Nom et Prénoms.');
      return;
    }

    if (!pin || pin.length < 4) {
      setError('Le code PIN de sécurité doit comporter au moins 4 chiffres.');
      return;
    }

    setIsLoading(true);

    // Simulate official security network verification
    setTimeout(() => {
      setIsLoading(false);
      onLoginSuccess({
        name: name.trim(),
        matricule: matricule.trim(),
        grade,
        station
      });
    }, 1200);
  };

  const handleQuickDemoLogin = (preset: { name: string; matricule: string; grade: string; station: string }) => {
    setIsLoading(true);
    setTimeout(() => {
      setIsLoading(false);
      onLoginSuccess(preset);
    }, 800);
  };

  return (
    <div className="max-w-md mx-auto bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xl sm:shadow-2xl overflow-hidden animate-fade-in relative">
      {/* Côte d'Ivoire national flag accent line at top (Orange, White, Green) */}
      <div className="h-2 flex w-full">
        <div className="bg-[#FF8C00] h-full flex-1" /> {/* Orange */}
        <div className="bg-white h-full flex-1" /> {/* White */}
        <div className="bg-[#009E60] h-full flex-1" /> {/* Green */}
      </div>

      <div className="p-5 sm:p-8 space-y-5 sm:space-y-6">
        {/* Header Logo & Seal */}
        <div className="text-center space-y-2.5 sm:space-y-3">
          <div className="mx-auto w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shadow-inner">
            <Shield className="w-7 h-7 sm:w-8 sm:h-8" />
          </div>
          
          <div className="space-y-1">
            <span className="text-[10px] font-black uppercase tracking-widest text-[#FF8C00] block">
              RÉPUBLIQUE DE CÔTE D'IVOIRE
            </span>
            <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider block">
              MINISTÈRE DE L'INTÉRIEUR ET DE LA SÉCURITÉ
            </span>
            <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
              Portail d'Accès Commissariats
            </h2>
            <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
              Identification requise pour l'enregistrement et la décharge officielle de pièces administratives perdues ou trouvées.
            </p>
          </div>
        </div>

        {/* Status indicator banner */}
        <div className="bg-indigo-50/50 border border-indigo-100/80 rounded-2xl p-3 flex items-center gap-3">
          <div className="p-1.5 rounded-lg bg-indigo-500 text-white shrink-0">
            <Lock className="w-3.5 h-3.5" />
          </div>
          <div className="text-left">
            <span className="text-[10px] font-black uppercase text-indigo-700 block">Accès Réglementé</span>
            <p className="text-[10px] text-indigo-900/70 font-medium">
              Chaque acte d'enregistrement ou de restitution physique de document est tracé et signé numériquement par l'agent de garde.
            </p>
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-semibold text-left animate-shake">
            {error}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleLogin} className="space-y-4 text-left">
          {/* Matricule */}
          <div className="space-y-1.5">
            <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider block">
              Matricule de Police (Identifiant)
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                <User className="w-4 h-4" />
              </span>
              <input
                type="text"
                value={matricule}
                onChange={(e) => setMatricule(e.target.value)}
                placeholder="Ex: 552.109"
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white transition-all text-slate-950"
              />
            </div>
          </div>

          {/* Nom et Prénoms */}
          <div className="space-y-1.5">
            <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider block">
              Nom & Prénoms de l'Officier
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                <BadgeCheck className="w-4 h-4" />
              </span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Lieutenant Kouakou Tyson"
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white transition-all text-slate-950"
              />
            </div>
          </div>

          {/* Grade */}
          <div className="space-y-1.5">
            <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider block">
              Grade Administratif
            </label>
            <select
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white transition-all text-slate-950"
            >
              {GRADES.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>

          {/* Commissariat */}
          <div className="space-y-1.5">
            <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider block">
              Commissariat d'Affectation
            </label>
            <div className="relative">
              <select
                value={station}
                onChange={(e) => setStation(e.target.value)}
                className="w-full pl-3 pr-8 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white transition-all text-slate-950 appearance-none"
              >
                {COMMISSARIATS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <span className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 pointer-events-none">
                <Building className="w-4 h-4" />
              </span>
            </div>
          </div>

          {/* PIN */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wider block">
                Code PIN de Securité
              </label>
              <span className="text-[10px] text-slate-400 font-medium">Pour démo: libre (ex: 1234)</span>
            </div>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                <Lock className="w-4 h-4" />
              </span>
              <input
                type={showPin ? 'text' : 'password'}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="••••"
                maxLength={8}
                className="w-full pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold tracking-widest focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white transition-all text-slate-950"
              />
              <button
                type="button"
                onClick={() => setShowPin(!showPin)}
                className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 transition-all cursor-pointer"
              >
                {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isLoading}
            className="w-full mt-4 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-400 text-white font-extrabold text-xs uppercase tracking-wider rounded-xl transition-all shadow-lg shadow-indigo-600/15 cursor-pointer flex items-center justify-center gap-2"
          >
            {isLoading ? (
              <>
                <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                <span>Vérification d'habilitation...</span>
              </>
            ) : (
              <span>S'authentifier sur le réseau</span>
            )}
          </button>
        </form>

        {/* Demo Fast presets */}
        <div className="border-t border-slate-100 pt-5 space-y-3">
          <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            <HelpCircle className="w-3.5 h-3.5 text-indigo-400" />
            <span>Simuler un profil d'agent de garde (Test)</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleQuickDemoLogin({
                name: 'Koffi Tyson',
                matricule: '552.109',
                grade: 'Commissaire de Police',
                station: '12ème Arrondissement - Cocody (Deux Plateaux)'
              })}
              disabled={isLoading}
              className="p-2.5 text-left border border-indigo-100 hover:border-indigo-300 hover:bg-indigo-50/30 rounded-xl transition-all cursor-pointer text-xs"
            >
              <strong className="text-slate-800 block text-[11px] font-bold">Commissaire Koffi</strong>
              <span className="text-[10px] text-slate-500 font-medium">Matricule: 552.109 • Cocody</span>
            </button>

            <button
              type="button"
              onClick={() => handleQuickDemoLogin({
                name: 'Mariam Diallo',
                matricule: '604.831',
                grade: 'Lieutenant de Police',
                station: '1er Arrondissement - Plateau (Abidjan Centre)'
              })}
              disabled={isLoading}
              className="p-2.5 text-left border border-indigo-100 hover:border-indigo-300 hover:bg-indigo-50/30 rounded-xl transition-all cursor-pointer text-xs"
            >
              <strong className="text-slate-800 block text-[11px] font-bold">Lieutenant Diallo</strong>
              <span className="text-[10px] text-slate-500 font-medium">Matricule: 604.831 • Plateau</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
