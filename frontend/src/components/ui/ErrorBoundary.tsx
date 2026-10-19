import React from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';

/**
 * Limite d'erreur des écrans chargés à la demande.
 *
 * Un module qui ne se télécharge pas (réseau faible, hors ligne, onglet resté
 * ouvert pendant une mise à jour du site) ne doit jamais vider la page : la
 * navigation reste visible et l'écran propose de réessayer.
 *
 * Sur une erreur de chargement de module, la page est rechargée une fois
 * automatiquement (le nouveau site connaît les nouveaux fichiers). Une garde
 * en sessionStorage empêche de recharger en boucle.
 */

const CLE_RECHARGEMENT = 'klata.rechargement-module';
/** Pas de second rechargement automatique dans cet intervalle */
const DELAI_GARDE_MS = 30_000;

/** Erreur de téléchargement d'un module JavaScript ou CSS chargé à la demande. */
export const estErreurDeChargement = (erreur: unknown) => {
  if (!(erreur instanceof Error)) return false;
  const texte = `${erreur.name} ${erreur.message}`;
  return /ChunkLoadError|Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS|Loading (CSS )?chunk .* failed/i.test(
    texte
  );
};

/** Recharge la page une seule fois ; renvoie false si la garde l'en empêche (ou hors ligne). */
const rechargerUneFois = () => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  try {
    const dernier = Number(sessionStorage.getItem(CLE_RECHARGEMENT) ?? 0);
    if (Date.now() - dernier < DELAI_GARDE_MS) return false;
    sessionStorage.setItem(CLE_RECHARGEMENT, String(Date.now()));
  } catch {
    // Sans sessionStorage, pas de garde fiable : on ne recharge pas automatiquement
    return false;
  }
  window.location.reload();
  return true;
};

export interface ErrorFallbackProps {
  erreurDeChargement: boolean;
  horsLigne: boolean;
  reessayer: () => void;
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
  /** Affichage de remplacement ; par défaut un encart avec « Réessayer » */
  fallback?: (props: ErrorFallbackProps) => React.ReactNode;
  /** Une nouvelle valeur efface l'erreur (ex. changement d'écran) */
  resetKey?: unknown;
  /** Lien de secours, pour les écrans sans barre de navigation */
  onHome?: () => void;
}

interface ErrorBoundaryState {
  erreur: unknown;
  horsLigne: boolean;
}

export default class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { erreur: null, horsLigne: false };

  static getDerivedStateFromError(erreur: unknown): Partial<ErrorBoundaryState> {
    return { erreur, horsLigne: typeof navigator !== 'undefined' && navigator.onLine === false };
  }

  componentDidCatch(erreur: unknown) {
    if (estErreurDeChargement(erreur)) rechargerUneFois();
    else console.error(erreur);
  }

  componentDidMount() {
    window.addEventListener('online', this.quandEnLigne);
  }

  componentWillUnmount() {
    window.removeEventListener('online', this.quandEnLigne);
  }

  componentDidUpdate(precedent: ErrorBoundaryProps) {
    if (this.state.erreur && precedent.resetKey !== this.props.resetKey) {
      this.setState({ erreur: null, horsLigne: false });
    }
  }

  /** Le réseau revient : on retente le chargement */
  private quandEnLigne = () => {
    if (this.state.erreur && estErreurDeChargement(this.state.erreur)) this.reessayer();
  };

  /**
   * React garde en mémoire l'échec d'un import à la demande : seul un
   * rechargement de la page relance le téléchargement du module.
   */
  private reessayer = () => {
    if (estErreurDeChargement(this.state.erreur)) {
      window.location.reload();
      return;
    }
    this.setState({ erreur: null, horsLigne: false });
  };

  render() {
    const { erreur, horsLigne } = this.state;
    if (!erreur) return this.props.children;
    const props: ErrorFallbackProps = {
      erreurDeChargement: estErreurDeChargement(erreur),
      horsLigne,
      reessayer: this.reessayer,
    };
    if (this.props.fallback) return this.props.fallback(props);
    return <ErrorPanel {...props} onHome={this.props.onHome} />;
  }
}

export function ErrorPanel({
  erreurDeChargement,
  horsLigne,
  reessayer,
  onHome,
}: ErrorFallbackProps & { onHome?: () => void }) {
  const Icone = horsLigne ? WifiOff : RefreshCw;
  return (
    <div className="max-w-md mx-auto my-12 sm:my-16 px-4" role="alert" id="screen-error">
      <div className="p-6 bg-white border border-slate-200 rounded-3xl text-center space-y-4">
        <span className="mx-auto w-12 h-12 rounded-full bg-amber-50 text-amber-700 flex items-center justify-center">
          <Icone className="w-6 h-6" aria-hidden="true" />
        </span>
        <div className="space-y-1">
          <p className="font-semibold text-slate-900">
            {horsLigne ? 'Vous êtes hors ligne' : 'Cet écran n’a pas pu s’ouvrir'}
          </p>
          <p className="text-sm text-slate-600 leading-relaxed">
            {horsLigne
              ? 'Cet écran n’a pas encore été enregistré sur votre téléphone. Reconnectez-vous à internet puis réessayez.'
              : erreurDeChargement
                ? 'La connexion a été interrompue pendant le chargement. Vérifiez votre réseau puis réessayez.'
                : 'Un problème inattendu est survenu. Réessayez ; si cela continue, revenez à l’accueil.'}
          </p>
        </div>
        <div className="flex flex-col xs:flex-row gap-2 justify-center">
          <button
            type="button"
            onClick={reessayer}
            className="inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            Réessayer
          </button>
          {onHome && (
            <button
              type="button"
              onClick={onHome}
              className="inline-flex items-center justify-center min-h-11 px-4 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
            >
              Revenir à l’accueil
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
