import React, { useState, useEffect } from 'react';
import { ShieldCheck, Check, ArrowRight, X } from 'lucide-react';
import { LogoMark } from './ui/Logo';
import { CGU_ACCEPTED_EVENT } from '../content/legal';

interface TermsConsentBannerProps {
  onOpenFullTerms: (tab?: 'cgu' | 'privacy' | 'antifraud') => void;
}

export default function TermsConsentBanner({ onOpenFullTerms }: TermsConsentBannerProps) {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    // Vérifier si l'utilisateur a déjà accepté les CGU
    const hasAccepted = localStorage.getItem('klata_cgu_accepted');
    if (!hasAccepted) {
      // Petite temporisation pour une apparition fluide
      const timer = setTimeout(() => {
        setIsVisible(true);
      }, 700);
      return () => clearTimeout(timer);
    }
  }, []);

  // Acceptation faite depuis la page légale
  useEffect(() => {
    const hide = () => setIsVisible(false);
    window.addEventListener(CGU_ACCEPTED_EVENT, hide);
    return () => window.removeEventListener(CGU_ACCEPTED_EVENT, hide);
  }, []);

  const handleAccept = () => {
    localStorage.setItem('klata_cgu_accepted', 'true');
    localStorage.setItem('klata_cgu_accepted_date', new Date().toISOString());
    setIsVisible(false);
  };

  if (!isVisible) return null;

  return (
    <aside 
      aria-label="Consentement aux conditions d'utilisation"
      className="fixed bottom-4 left-4 right-4 md:left-6 md:right-auto md:max-w-xl z-50 animate-bounce-subtle"
      id="terms-consent-banner"
    >
      <div className="bg-slate-900/95 backdrop-blur-md text-white p-5 rounded-3xl shadow-2xl border border-slate-700/80 ring-1 ring-white/10">
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-2xl bg-indigo-600/90 flex items-center justify-center shrink-0 shadow-lg shadow-indigo-600/30">
            <LogoMark className="w-6 h-6" primary="#FFFFFF" accent="#EE7D4A" title="KLATA" />
          </div>

          <div className="flex-1 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-black tracking-tight text-white">
                  Conditions Générales d'Utilisation
                </h3>
                <span className="text-[10px] font-bold bg-indigo-500/30 text-indigo-300 border border-indigo-500/40 px-2 py-0.5 rounded-full">
                  Obligatoire
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Pour garantir la sécurité des transactions et la protection des documents officiels, l'utilisation de <strong className="text-white">KLATA</strong> implique le respect strict du protocole de séquestre (90/10), du dépôt sous 48h en commissariat et de la conformité légale APDP-CI.
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleAccept}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl transition-all shadow-md shadow-indigo-600/30 flex items-center gap-1.5 cursor-pointer"
                id="btn-accept-cgu-banner"
              >
                <Check className="w-4 h-4 text-emerald-300" />
                <span>Accepter & Continuer</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenFullTerms('cgu')}
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs rounded-xl border border-slate-700 transition-all flex items-center gap-1 cursor-pointer"
                id="btn-read-cgu-banner"
              >
                <span>Lire les CGU</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
