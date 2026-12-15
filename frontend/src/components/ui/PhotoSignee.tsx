import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ImageOff, RotateCw } from 'lucide-react';

/**
 * Photos envoyées (pièces d'identité, pièces trouvées, photo de dépôt) : le
 * serveur ne les sert que par lien signé, /api/v1/fichiers/<jeton>/, valable
 * une dizaine de minutes (404 ensuite). Un écran resté ouvert plus longtemps
 * affiche donc un lien expiré : on recharge alors la donnée qui le porte
 * (dossier, registre…) pour obtenir un lien neuf.
 *
 * Garde-fous contre les boucles :
 * - une seule tentative automatique par adresse (mémorisée pour la session,
 *   en mémoire seulement : ces liens ne sont jamais écrits dans un stockage) ;
 * - une seule tentative automatique par image tant qu'aucune photo ne s'est
 *   affichée : si le lien neuf échoue aussi, l'état de repli s'affiche et seul
 *   le bouton « Réessayer » relance un rechargement.
 */

const LIEN_SIGNE = /\/api\/v1\/fichiers\/[^/]+\/?(?:[?#].*)?$/;

/** Vrai pour un lien signé du serveur (pas pour un aperçu local data:/blob:). */
export const estLienSigne = (url?: string | null): url is string => Boolean(url && LIEN_SIGNE.test(url));

/** Adresses dont le renouvellement automatique a déjà été tenté */
const dejaRenouvelees = new Set<string>();

/**
 * Plusieurs photos d'un même écran peuvent expirer en même temps : un seul
 * rechargement est lancé, les autres attendent le même.
 */
export function useRechargementPartage(recharger: () => Promise<unknown>) {
  const enCours = useRef<Promise<void> | null>(null);
  const derniere = useRef(recharger);
  derniere.current = recharger;
  return useCallback(() => {
    if (!enCours.current) {
      enCours.current = Promise.resolve()
        .then(() => derniere.current())
        .then(
          () => undefined,
          () => undefined
        )
        .finally(() => {
          enCours.current = null;
        });
    }
    return enCours.current;
  }, []);
}

type Phase = 'affichage' | 'renouvellement' | 'apres-renouvellement' | 'echec';

interface PhotoSigneeProps {
  src: string;
  alt: string;
  /** Classes de l'image */
  className?: string;
  /** Classes de la zone de repli (mêmes dimensions que l'image, en général) */
  fallbackClassName?: string;
  /** Recharge la donnée qui porte ce lien ; le parent repasse ensuite un `src` neuf */
  onRenouveler?: () => Promise<unknown>;
  /** Prévient le parent quand la photo laisse place à l'état de repli (pour masquer ses surimpressions) */
  onAfficheeChange?: (affichee: boolean) => void;
}

export default function PhotoSignee({
  src,
  alt,
  className = '',
  fallbackClassName = '',
  onRenouveler,
  onAfficheeChange,
}: PhotoSigneeProps) {
  const [phase, setPhase] = useState<Phase>('affichage');
  /** Change à chaque nouvel essai, pour recharger l'image même si l'adresse est identique */
  const [essai, setEssai] = useState(0);
  /** Adresse qui vient d'échouer */
  const echouee = useRef<string | null>(null);
  /** Tentative automatique déjà faite depuis la dernière photo affichée */
  const automatiqueFaite = useRef(false);
  /** Le dernier rechargement vient du bouton « Réessayer » */
  const manuel = useRef(false);
  const monte = useRef(true);

  useEffect(() => {
    monte.current = true;
    return () => {
      monte.current = false;
    };
  }, []);

  const affichee = phase === 'affichage';
  const prevenir = useRef(onAfficheeChange);
  prevenir.current = onAfficheeChange;
  useEffect(() => {
    prevenir.current?.(affichee);
  }, [affichee]);

  // Une autre adresse arrive (autre photo du carrousel, données rechargées ailleurs) : on l'essaie
  useEffect(() => {
    if (src !== echouee.current) setPhase(prev => (prev === 'echec' ? 'affichage' : prev));
  }, [src]);

  // Après le rechargement, le parent a repassé ses données : lien neuf, ou même lien (échec)
  useEffect(() => {
    if (phase !== 'apres-renouvellement') return;
    if (src === echouee.current && !manuel.current) {
      setPhase('echec');
    } else {
      manuel.current = false;
      setEssai(n => n + 1);
      setPhase('affichage');
    }
  }, [phase, src]);

  const renouveler = async (url: string, parBouton: boolean) => {
    echouee.current = url;
    manuel.current = parBouton;
    if (!onRenouveler) {
      // Rien à recharger : le bouton relance simplement l'affichage
      if (parBouton) {
        setEssai(n => n + 1);
        setPhase('affichage');
      } else {
        setPhase('echec');
      }
      return;
    }
    setPhase('renouvellement');
    try {
      await onRenouveler();
    } catch {
      // Réseau ou serveur indisponible : l'état de repli s'affichera
    }
    if (monte.current) setPhase('apres-renouvellement');
  };

  const surErreur = () => {
    const url = src;
    const peutRenouveler =
      estLienSigne(url) && onRenouveler && !automatiqueFaite.current && !dejaRenouvelees.has(url);
    if (!peutRenouveler) {
      echouee.current = url;
      setPhase('echec');
      return;
    }
    automatiqueFaite.current = true;
    dejaRenouvelees.add(url);
    void renouveler(url, false);
  };

  const surChargement = () => {
    automatiqueFaite.current = false;
    echouee.current = null;
  };

  if (phase === 'echec' || phase === 'renouvellement' || phase === 'apres-renouvellement') {
    const enCours = phase !== 'echec';
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 p-4 text-center bg-slate-100 text-slate-600 ${fallbackClassName}`}
        role="status"
        aria-live="polite"
        aria-busy={enCours}
        data-photo-etat={enCours ? 'chargement' : 'indisponible'}
      >
        {enCours ? (
          <>
            <RotateCw className="w-6 h-6 text-slate-400 motion-safe:animate-spin" aria-hidden="true" />
            <span className="text-sm">Chargement de la photo…</span>
          </>
        ) : (
          <>
            <ImageOff className="w-7 h-7 text-slate-400" aria-hidden="true" />
            <span className="text-sm font-medium text-slate-700">Photo indisponible</span>
            <button
              type="button"
              onClick={e => {
                e.stopPropagation();
                void renouveler(src, true);
              }}
              className="min-h-11 px-4 inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 text-sm font-semibold text-slate-900 hover:border-slate-300 hover:bg-slate-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
            >
              <RotateCw className="w-4 h-4" aria-hidden="true" />
              Réessayer
            </button>
          </>
        )}
      </div>
    );
  }

  return <img key={`${src}#${essai}`} src={src} alt={alt} className={className} onError={surErreur} onLoad={surChargement} />;
}
