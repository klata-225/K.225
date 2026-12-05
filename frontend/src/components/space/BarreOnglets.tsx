import { FileQuestionMark, HandHelping, Home, UserRound, WalletMinimal } from '../ui/icones';

interface BarreOngletsProps {
  activeSection: string;
  onNavigate: (section: string) => void;
  /** Demandes en attente d'une réponse : pastille sur « Accueil » */
  badgeAccueil?: number;
}

const ONGLETS = [
  { section: 'space', label: 'Accueil', icone: Home, sousPages: ['space-requests', 'space-matches', 'space-notifications', 'space-settings'] },
  { section: 'space-lost', label: 'Perdus', icone: FileQuestionMark, sousPages: [] },
  { section: 'space-found', label: 'Trouvés', icone: HandHelping, sousPages: [] },
  { section: 'space-wallet', label: 'Argent', icone: WalletMinimal, sousPages: ['space-payments'] },
  { section: 'space-account', label: 'Compte', icone: UserRound, sousPages: [] },
];

/** Barre d'onglets de l'espace, en bas de l'écran (comme une application), sur téléphone comme sur ordinateur. */
export default function BarreOnglets({ activeSection, onNavigate, badgeAccueil = 0 }: BarreOngletsProps) {
  return (
    <nav
      aria-label="Navigation de l’espace"
      className="fixed inset-x-0 bottom-0 z-40 bg-white/90 backdrop-blur-xl border-t border-slate-900/[0.06] shadow-[0_-8px_24px_-16px_rgba(15,23,42,0.25)] pb-[env(safe-area-inset-bottom)]"
      id="space-tabbar"
    >
      <ul className="grid grid-cols-5 max-w-lg mx-auto px-1">
        {ONGLETS.map(({ section, label, icone: Icone, sousPages }) => {
          const actif = activeSection === section || sousPages.includes(activeSection);
          const badge = section === 'space' ? badgeAccueil : 0;
          return (
            <li key={section}>
              <button
                type="button"
                onClick={() => onNavigate(section)}
                aria-current={actif ? 'page' : undefined}
                className={`relative w-full flex flex-col items-center gap-1 pt-2 pb-2.5 text-[11px] font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-500 rounded-2xl ${
                  actif ? 'text-indigo-900' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <span
                  className={`relative flex items-center justify-center w-14 h-8 rounded-full transition-colors ${
                    actif ? 'bg-indigo-100/80' : ''
                  }`}
                >
                  <Icone className="w-[22px] h-[22px]" strokeWidth={actif ? 2 : 1.6} aria-hidden="true" />
                  {badge > 0 && (
                    <span className="absolute -top-0.5 right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-accent-500 text-white text-[10px] font-bold leading-[18px] text-center ring-2 ring-white">
                      {badge > 9 ? '9+' : badge}
                    </span>
                  )}
                </span>
                {label}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
