/**
 * Petites illustrations des pages vides, aux couleurs de KLATA
 * (bleu marine, orange, vert). Décoratives : masquées aux lecteurs d'écran.
 */
type Sujet = 'perdu' | 'trouve' | 'argent' | 'demandes';

const NAVY = '#0A2463';
const ORANGE = '#E86A2E';
const VERT = '#10B981';
const FOND = '#EEF2FA';

function Document({ x = 0, y = 0 }: { x?: number; y?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="0" y="0" width="56" height="70" rx="9" fill="#FFFFFF" stroke={NAVY} strokeWidth="2.5" />
      <rect x="10" y="12" width="16" height="16" rx="4" fill={FOND} stroke={NAVY} strokeWidth="2" />
      <path d="M32 16h14M32 24h10M10 40h36M10 49h28M10 58h20" stroke={NAVY} strokeWidth="2.5" strokeLinecap="round" opacity="0.35" />
    </g>
  );
}

export default function IllustrationVide({ sujet, className = '' }: { sujet: Sujet; className?: string }) {
  return (
    <svg viewBox="0 0 160 120" className={`w-40 h-30 mx-auto ${className}`} aria-hidden="true" focusable="false">
      {/* Fond doux */}
      <ellipse cx="80" cy="62" rx="62" ry="48" fill={FOND} />
      <circle cx="28" cy="24" r="4" fill={ORANGE} opacity="0.5" />
      <circle cx="136" cy="30" r="3" fill={VERT} opacity="0.6" />
      <circle cx="132" cy="96" r="5" fill={NAVY} opacity="0.12" />

      {sujet === 'perdu' && (
        <>
          <Document x={46} y={24} />
          {/* Loupe */}
          <circle cx="104" cy="74" r="15" fill="#FFFFFF" stroke={ORANGE} strokeWidth="4" />
          <path d="M115 85l11 11" stroke={ORANGE} strokeWidth="5" strokeLinecap="round" />
          <path d="M100 70a6 6 0 0 1 8 0" stroke={ORANGE} strokeWidth="2.5" strokeLinecap="round" opacity="0.5" fill="none" />
        </>
      )}

      {sujet === 'trouve' && (
        <>
          <Document x={46} y={24} />
          {/* Coche verte */}
          <circle cx="106" cy="80" r="16" fill={VERT} />
          <path d="M98 80l6 6 10-11" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </>
      )}

      {sujet === 'argent' && (
        <>
          {/* Portefeuille */}
          <rect x="40" y="38" width="76" height="54" rx="12" fill={NAVY} />
          <rect x="40" y="38" width="76" height="16" rx="8" fill="#1D3A8A" />
          <rect x="88" y="58" width="32" height="20" rx="8" fill="#FFFFFF" />
          <circle cx="99" cy="68" r="4" fill={ORANGE} />
          {/* Pièces */}
          <circle cx="120" cy="34" r="11" fill={ORANGE} />
          <circle cx="120" cy="34" r="6" fill="none" stroke="#FFFFFF" strokeWidth="2" opacity="0.7" />
          <circle cx="36" cy="88" r="8" fill={VERT} opacity="0.85" />
        </>
      )}

      {sujet === 'demandes' && (
        <>
          {/* Deux bulles */}
          <path d="M38 36h52a10 10 0 0 1 10 10v20a10 10 0 0 1-10 10H58l-12 10v-10h-8a10 10 0 0 1-10-10V46a10 10 0 0 1 10-10z" fill="#FFFFFF" stroke={NAVY} strokeWidth="2.5" />
          <path d="M44 52h36M44 61h24" stroke={NAVY} strokeWidth="2.5" strokeLinecap="round" opacity="0.35" />
          <path d="M84 58h38a9 9 0 0 1 9 9v16a9 9 0 0 1-9 9h-4v9l-11-9H84a9 9 0 0 1-9-9V67a9 9 0 0 1 9-9z" fill={ORANGE} />
          <circle cx="95" cy="75" r="2.5" fill="#FFFFFF" />
          <circle cx="104" cy="75" r="2.5" fill="#FFFFFF" />
          <circle cx="113" cy="75" r="2.5" fill="#FFFFFF" />
        </>
      )}
    </svg>
  );
}
