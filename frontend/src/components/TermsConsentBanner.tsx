import React, { useState, useEffect } from 'react';
import { Check, ArrowRight } from 'lucide-react';
import { LogoMark } from './ui/Logo';
import { CGU_ACCEPTED_EVENT } from '../content/legal';
import { CGU_VERSION, enregistrerAcceptationLocale, versionAccepteeLocalement } from '../lib/consentement';

/** Consentement à demander à un compte connecté (enregistré sur le serveur) */
export interface AccountConsent {
  /** 'manquant' : jamais accepté ; 'perime' : les CGU ont changé depuis */
  state: 'manquant' | 'perime';
  version: string;
  sending: boolean;
  error: string;
}

interface TermsConsentBannerProps {
  onOpenFullTerms: (tab?: 'cgu' | 'privacy' | 'antifraud') => void;
  /** Connecté : l'accord est envoyé au serveur ; null pour un visiteur (accord gardé dans le navigateur) */
  account?: AccountConsent | null;
  /** Compte connecté dont l'accord est déjà enregistré */
  hidden?: boolean;
}

export default function TermsConsentBanner({ onOpenFullTerms, account = null, hidden = false }: TermsConsentBannerProps) {
  const [visitorVisible, setVisitorVisible] = useState(false);

  useEffect(() => {
    // Visiteur : l'accord déjà donné dans ce navigateur, pour cette version, suffit
    if (versionAccepteeLocalement() !== CGU_VERSION) {
      // Petite temporisation pour une apparition fluide
      const timer = setTimeout(() => setVisitorVisible(true), 700);
      return () => clearTimeout(timer);
    }
  }, []);

  // Acceptation faite depuis la page légale
  useEffect(() => {
    const hide = () => setVisitorVisible(false);
    window.addEventListener(CGU_ACCEPTED_EVENT, hide);
    return () => window.removeEventListener(CGU_ACCEPTED_EVENT, hide);
  }, []);

  /** Garde l'accord dans le navigateur ; connecté, l'application l'envoie au serveur (événement). */
  const handleAccept = () => {
    enregistrerAcceptationLocale();
    setVisitorVisible(false);
    window.dispatchEvent(new Event(CGU_ACCEPTED_EVENT));
  };

  if (hidden) return null;
  if (!account && !visitorVisible) return null;

  const updated = account?.state === 'perime';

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
                  {updated ? 'Nos conditions ont changé' : "Conditions Générales d'Utilisation"}
                </h3>
                <span className="text-[10px] font-bold bg-indigo-500/30 text-indigo-300 border border-indigo-500/40 px-2 py-0.5 rounded-full">
                  Obligatoire
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              {updated ? (
                <>
                  Les conditions d'utilisation de <strong className="text-white">KLATA</strong> ont été mises à jour
                  (version {account?.version}). Lisez-les puis acceptez-les pour continuer à utiliser votre compte.
                </>
              ) : (
                <>
                  Pour garantir la sécurité des transactions et la protection des documents officiels, l'utilisation de{' '}
                  <strong className="text-white">KLATA</strong> implique le respect du protocole de séquestre, du dépôt sous
                  48 h ouvrées en commissariat et des règles de protection des données personnelles (loi n° 2013-450).
                </>
              )}
            </p>

            {account?.error && (
              <p className="text-xs font-semibold text-rose-300" role="alert">
                {account.error}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleAccept}
                disabled={account?.sending}
                className="min-h-11 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-bold text-xs rounded-xl transition-all shadow-md shadow-indigo-600/30 flex items-center gap-1.5 cursor-pointer"
                id="btn-accept-cgu-banner"
              >
                <Check className="w-4 h-4 text-emerald-300" aria-hidden="true" />
                <span>{account?.sending ? 'Enregistrement…' : account?.error ? 'Réessayer' : 'Accepter & Continuer'}</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenFullTerms('cgu')}
                className="min-h-11 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs rounded-xl border border-slate-700 transition-all flex items-center gap-1 cursor-pointer"
                id="btn-read-cgu-banner"
              >
                <span>Lire les CGU</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
