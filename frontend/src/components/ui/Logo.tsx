import React, { useId } from 'react';

interface LogoMarkProps {
  className?: string;
  /** Couleur des piliers et de l'anneau supérieur */
  primary?: string;
  /** Couleur de l'anneau inférieur */
  accent?: string;
  title?: string;
}

// Géométrie (viewBox 48×48) : deux anneaux entrelacés encadrés par deux piliers.
const STROKE = 3.4;
const GAP = STROKE + 2.4;
const PILLARS = 'M10 6V42M38 6V42';
const RING_TOP = { cx: 24, cy: 18, r: 9 };
const RING_BOTTOM = { cx: 24, cy: 30, r: 9 };

/**
 * Symbole KLATA, inspiré d'un motif Adinkra : deux anneaux liés
 * (le propriétaire et l'inventeur) protégés par deux piliers (le séquestre et le commissariat).
 * Les masques créent l'entrelacement : fond transparent, utilisable sur toute couleur.
 */
export function LogoMark({ className = 'w-10 h-10', primary = '#0A2463', accent = '#E05C1A', title }: LogoMarkProps) {
  const id = useId();

  return (
    <svg viewBox="0 0 48 48" className={className} fill="none" strokeLinecap="round" role={title ? 'img' : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      <defs>
        <clipPath id={`${id}-left`}>
          <rect x="9" y="17" width="12" height="14" />
        </clipPath>
        <clipPath id={`${id}-right`}>
          <rect x="27" y="17" width="12" height="14" />
        </clipPath>
        {/* À gauche, l'anneau supérieur passe devant */}
        <mask id={`${id}-under-left`} maskUnits="userSpaceOnUse" x="0" y="0" width="48" height="48">
          <rect width="48" height="48" fill="#fff" />
          <circle {...RING_TOP} stroke="#000" strokeWidth={GAP} clipPath={`url(#${id}-left)`} />
        </mask>
        {/* À droite, l'anneau inférieur passe devant */}
        <mask id={`${id}-under-right`} maskUnits="userSpaceOnUse" x="0" y="0" width="48" height="48">
          <rect width="48" height="48" fill="#fff" />
          <circle {...RING_BOTTOM} stroke="#000" strokeWidth={GAP} clipPath={`url(#${id}-right)`} />
        </mask>
      </defs>

      <path d={PILLARS} stroke={primary} strokeWidth={STROKE} />
      <circle {...RING_BOTTOM} stroke={accent} strokeWidth={STROKE} mask={`url(#${id}-under-left)`} />
      <circle {...RING_TOP} stroke={primary} strokeWidth={STROKE} mask={`url(#${id}-under-right)`} />
    </svg>
  );
}

interface LogoWatermarkProps {
  /** Classes de position, ex. "top-8 right-8" */
  className?: string;
  size?: string;
  opacity?: number;
}

/**
 * Symbole en filigrane pour les grandes surfaces bleu marine.
 * Décoratif : il se place dans une zone libre et passe derrière le contenu.
 */
export function LogoWatermark({ className = '', size = 'w-72 h-72', opacity = 0.07 }: LogoWatermarkProps) {
  return (
    <div aria-hidden="true" className={`pointer-events-none absolute select-none ${className}`} style={{ opacity }}>
      <LogoMark className={size} primary="#FFFFFF" accent="#FFFFFF" />
    </div>
  );
}

interface LogoProps {
  tone?: 'light' | 'dark';
  size?: 'md' | 'lg';
  className?: string;
}

/** Symbole + nom de marque. `dark` pour les fonds bleu marine. */
export default function Logo({ tone = 'light', size = 'md', className = '' }: LogoProps) {
  const isDark = tone === 'dark';
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <LogoMark
        className={size === 'lg' ? 'w-11 h-11' : 'w-9 h-9'}
        primary={isDark ? '#FFFFFF' : '#0A2463'}
        accent={isDark ? '#EE7D4A' : '#E05C1A'}
      />
      <span className={`font-black tracking-tight leading-none ${size === 'lg' ? 'text-2xl' : 'text-xl'} ${isDark ? 'text-white' : 'text-slate-900'}`}>
        KLATA
      </span>
    </span>
  );
}
