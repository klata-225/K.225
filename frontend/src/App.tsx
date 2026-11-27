/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { CheckCircle, Info, X } from 'lucide-react';
import Navbar from './components/Navbar';
import HomePage from './pages/HomePage';
import Logo from './components/ui/Logo';
import { AlertActions, UrgentRequest } from './components/commissariat/alerts';
import type { CommissariatTab } from './components/commissariat/CommissariatShell';
import type { PendingMatch, Wallet } from './components/space/MySpace';
import { DepositRecord } from './components/commissariat/register';
import { PoliceStation, StationOption } from './components/commissariat/stations';
import { Withdrawal } from './components/inventor/withdrawals';
import { CGU_ACCEPTED_EVENT, LegalTab, legalTabFromHash, OSM_ATTRIBUTION, OSM_COPYRIGHT_URL, setLegalHash } from './content/legal';
import { enregistrerAcceptationLocale, etatConsentement, versionAccepteeLocalement } from './lib/consentement';
import TermsConsentBanner from './components/TermsConsentBanner';
import BarreOnglets from './components/space/BarreOnglets';
import SqueletteEspace from './components/space/SqueletteEspace';
import ErrorBoundary, { ErrorFallbackProps } from './components/ui/ErrorBoundary';
import { User, DeclarationPerte, DeclarationDecouverte, Demande, Testimonial } from './types';
import { myFinderDossiers } from './lib/dossiers';
import { pathOf, sectionFromPath } from './lib/routes';
import { viderCachesApplication } from './lib/pwa';
import { argent, commissariat, compte, documents, dossiers, notifications as notificationsApi, paiements, temoignages } from './api/klata';
import { ApiError, enregistrerJetons, estConnecte, quandSessionChangeAilleurs, quandSessionExpiree } from './api/client';
import { ApiAgent, ApiNotification, ApiPerte } from './api/types';
import {
  dateFr,
  decouverteDuDossier,
  versAlerte,
  versDecouverte,
  versDemande,
  versDepot,
  versFichePoste,
  versPerte,
  versPoste,
  versRetrait,
  versTemoignage,
  versUtilisateur,
} from './api/conversion';

// Écrans chargés à la demande : la page d'accueil s'affiche sans attendre le reste
const HowItWorks = lazy(() => import('./components/HowItWorks'));
const PricingGrid = lazy(() => import('./components/PricingGrid'));
const DeclarationForm = lazy(() => import('./components/DeclarationForm'));
const SECTIONS_AVEC_PIED_DE_PAGE: string[] = ['home', 'how-it-works', 'about', 'pricing', 'legal'];
const OTPAuthModal = lazy(() => import('./components/OTPAuthModal'));
const TrackingView = lazy(() => import('./components/TrackingView'));
const DepotForm = lazy(() => import('./components/DepotForm'));
const AgentValidationPanel = lazy(() => import('./components/AgentValidationPanel'));
const RestitutionConfirmation = lazy(() => import('./components/RestitutionConfirmation'));
const AgentDashboard = lazy(() => import('./components/AgentDashboard'));
const CommissariatLogin = lazy(() => import('./components/CommissariatLogin'));
const CommissariatShell = lazy(() => import('./components/commissariat/CommissariatShell'));
const StationsRail = lazy(() => import('./components/commissariat/StationsRail'));
const RegisterTable = lazy(() => import('./components/commissariat/RegisterTable'));
const DepositDetail = lazy(() => import('./components/commissariat/DepositDetail'));
const LegalPage = lazy(() => import('./pages/LegalPage'));
const AboutPage = lazy(() => import('./pages/AboutPage'));
const MySpace = lazy(() => import('./components/space/MySpace'));
const SupervisionPage = lazy(() => import('./pages/SupervisionPage'));
const InventoryPanel = lazy(() => import('./components/commissariat/InventoryPanel'));

/** Les écrans de l'espace personnel : un seul espace, quels que soient mes dossiers. */
const SPACE_SECTIONS = [
  'space',
  'space-requests',
  'space-matches',
  'space-wallet',
  'space-withdraw',
  'space-payments',
  'space-pay',
  'space-notifications',
  'space-lost',
  'space-found',
  'space-account',
  'space-settings',
];

/** Jeton de décharge présent dans l'adresse (QR scanné au guichet), retiré aussitôt de la barre d'adresse. */
const lireJetonDecharge = () => {
  const params = new URLSearchParams(window.location.search);
  const jeton = params.get('decharge');
  if (jeton) {
    params.delete('decharge');
    const reste = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${reste ? `?${reste}` : ''}${window.location.hash}`);
  }
  return jeton;
};

/**
 * Retour de la page de l'opérateur (/espace?paiement=ok|echec&reference=…) :
 * la référence est lue puis retirée de la barre d'adresse. Le « ok » ou « echec »
 * de l'adresse ne prouve rien : seul le statut relu par le serveur compte.
 */
const lireRetourPaiement = () => {
  const params = new URLSearchParams(window.location.search);
  if (!params.has('paiement')) return null;
  const reference = params.get('reference');
  params.delete('paiement');
  params.delete('reference');
  const reste = params.toString();
  window.history.replaceState(null, '', `${window.location.pathname}${reste ? `?${reste}` : ''}${window.location.hash}`);
  return reference;
};

/** Paiement encore en attente au retour : nouvelle question au serveur toutes les 5 s, pendant une minute */
const RETOUR_PAIEMENT_ESSAIS = 12;
const RETOUR_PAIEMENT_INTERVALLE = 5_000;

const errorText = (error: unknown) => (error instanceof Error ? error.message : 'Une erreur est survenue.');

/** Réclamation en attente de connexion : la pièce, et la perte déjà déclarée si on la connaît */
interface PendingClaim {
  foundDecId: string;
  docType?: string;
  lossId?: string;
}

interface Notice {
  tone: 'success' | 'info' | 'error';
  text: string;
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const initialLegalTab = legalTabFromHash(window.location.hash);
  const [activeSection, setActiveSectionState] = useState<string>(() =>
    initialLegalTab ? 'legal' : sectionFromPath(window.location.pathname)
  );
  /** La session enregistrée a été vérifiée au chargement (connectée ou non) */
  const [sessionChecked, setSessionChecked] = useState(false);

  /** Change d'écran et d'adresse : le bouton retour ramène à l'écran précédent. */
  const setActiveSection = useCallback((section: string) => {
    setActiveSectionState(section);
    const path = pathOf(section);
    if (window.location.pathname !== path) {
      const hash = section === 'legal' ? window.location.hash : '';
      window.history.pushState({ section }, '', `${path}${window.location.search}${hash}`);
    }
  }, []);

  // Retour et avance du navigateur
  useEffect(() => {
    const onPop = () => {
      setActiveSectionState(legalTabFromHash(window.location.hash) ? 'legal' : sectionFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const [isOtpOpen, setIsOtpOpen] = useState(false);
  /** La modale de connexion n'est téléchargée qu'à sa première ouverture */
  const [otpMounted, setOtpMounted] = useState(false);
  useEffect(() => {
    if (isOtpOpen) setOtpMounted(true);
  }, [isOtpOpen]);
  const [otpDefaultMode, setOtpDefaultMode] = useState<'login' | 'register'>('login');
  /** Message affiché après le rattachement des déclarations au compte */
  const [mergeNotice, setMergeNotice] = useState('');
  /** Message global (réclamation, décharge…) affiché en haut de l'écran */
  const [appNotice, setAppNotice] = useState<Notice | null>(null);
  const [pendingClaim, setPendingClaim] = useState<PendingClaim | null>(null);
  /** Type présélectionné quand on doit d'abord déclarer sa perte pour réclamer une pièce */
  const [declareDocType, setDeclareDocType] = useState<string | undefined>(undefined);
  const [dechargeToken, setDechargeToken] = useState<string | null>(lireJetonDecharge);
  const [paymentReference, setPaymentReference] = useState<string | null>(lireRetourPaiement);
  const paymentTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(paymentTimer.current), []);
  const [legalTab, setLegalTab] = useState<LegalTab>(initialLegalTab ?? 'cgu');
  const [legalReturnSection, setLegalReturnSection] = useState('home');
  /** Écran à rouvrir après la connexion (lien direct vers l'espace) */
  const [returnSection, setReturnSection] = useState<string | null>(null);
  /** Données de l'espace en cours de chargement juste après la connexion */
  const [espaceEnChargement, setEspaceEnChargement] = useState(false);

  const changeLegalTab = (tab: LegalTab) => {
    setLegalTab(tab);
    setLegalHash(tab);
  };

  const openLegalPage = (tab: LegalTab = 'cgu') => {
    changeLegalTab(tab);
    if (activeSection !== 'legal') setLegalReturnSection(activeSection);
    setActiveSection('legal');
    window.scrollTo({ top: 0 });
  };

  const goTo = (section: string) => {
    setActiveSection(section);
    window.scrollTo({ top: 0 });
  };

  // ---------------------------------------------------------------- données publiques

  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [stations, setStations] = useState<StationOption[]>([]);
  const [stationCards, setStationCards] = useState<PoliceStation[]>([]);

  const chargerTemoignages = useCallback(async () => {
    try {
      setTestimonials((await temoignages.liste()).map(versTemoignage));
    } catch {
      // Section masquée si la liste n'est pas disponible
    }
  }, []);

  /** Postes partenaires ; rejette si la liste n'a pas pu être chargée (l'écran propose de réessayer). */
  const chargerPostes = useCallback(async () => {
    const postes = await commissariat.postes();
    setStations(postes.map(versPoste));
    setStationCards(postes.map(versFichePoste));
  }, []);

  useEffect(() => {
    void chargerTemoignages();
    chargerPostes().catch(() => undefined);
  }, [chargerTemoignages, chargerPostes]);

  // ---------------------------------------------------------------- espace personnel

  const [lossDeclarations, setLossDeclarations] = useState<DeclarationPerte[]>([]);
  const [foundDeclarations, setFoundDeclarations] = useState<DeclarationDecouverte[]>([]);
  const [demandes, setDemandes] = useState<Demande[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  /** Pièces trouvées qui correspondent à mes pertes, pas encore réclamées */
  const [pendingMatches, setPendingMatches] = useState<PendingMatch[]>([]);
  const [notificationList, setNotificationList] = useState<ApiNotification[]>([]);

  const chargerNotifications = useCallback(async () => {
    try {
      setNotificationList(await notificationsApi.liste());
    } catch {
      // Sans réseau, on garde la dernière liste connue
    }
  }, []);

  const lireNotifications = useCallback(async () => {
    setNotificationList(prev => prev.map(n => ({ ...n, is_read: true })));
    await notificationsApi.toutMarquerLu().catch(() => undefined);
  }, []);
  const [payingDemandeId, setPayingDemandeId] = useState<string | null>(null);

  const viderEspace = () => {
    setLossDeclarations([]);
    setFoundDeclarations([]);
    setDemandes([]);
    setWithdrawals([]);
    setWallet(null);
    setPendingMatches([]);
    setNotificationList([]);
  };

  /** Recharge tout ce qui concerne la personne connectée ; renvoie ses pertes pour enchaîner une réclamation. */
  const chargerEspace = useCallback(async (user: User): Promise<ApiPerte[]> => {
    const [pertes, decouvertes, mesDossiers, portefeuille, retraits, correspondances] = await Promise.all([
      documents.mesPertes(),
      documents.mesDecouvertes(),
      dossiers.mesDossiers(),
      argent.portefeuille(),
      argent.retraits(),
      documents.correspondances().catch(() => []),
    ]);
    const miennes = decouvertes.map(d => versDecouverte(d, user.phone));
    // Les pièces vues depuis mes dossiers de propriétaire (photos après accord)
    const vues = mesDossiers
      .map(d => decouverteDuDossier(d))
      .filter((d): d is DeclarationDecouverte => d !== null && !miennes.some(m => m.id === d.id));

    setLossDeclarations(pertes.map(versPerte));
    setFoundDeclarations([...miennes, ...vues]);
    setDemandes(mesDossiers.map(d => versDemande(d, user)));
    setWithdrawals(retraits.map(versRetrait));
    setPendingMatches(
      correspondances.map(c => ({
        foundDecId: String(c.decouverte),
        lossId: String(c.perte),
        documentTypeId: c.type_document,
        foundPlace: c.lieu_decouverte,
        foundDate: dateFr(c.date_decouverte),
      }))
    );
    setWallet({
      available: Number(portefeuille.disponible),
      upcoming: Number(portefeuille.a_venir),
      earned: Number(portefeuille.total_gagne),
      withdrawn: Number(portefeuille.total_retire),
      minimum: Number(portefeuille.retrait_minimum),
    });
    void chargerNotifications();
    return pertes;
  }, [chargerNotifications]);

  const rafraichir = useCallback(async () => {
    if (!currentUser) return;
    await chargerEspace(currentUser);
    void chargerTemoignages();
  }, [currentUser, chargerEspace, chargerTemoignages]);

  // ---------------------------------------------------------------- espace commissariat

  const [agent, setAgent] = useState<ApiAgent | null>(null);
  const [commissariatStep, setCommissariatStep] = useState<'validation' | 'cloture'>('validation');
  const [commissariatTab, setCommissariatTab] = useState<CommissariatTab>('dashboard');
  const [restitution, setRestitution] = useState<{ docName: string; date: string } | null>(null);
  const [urgentAlerts, setUrgentAlerts] = useState<UrgentRequest[]>([]);
  const [deposits, setDeposits] = useState<DepositRecord[]>([]);
  const [registerQuery, setRegisterQuery] = useState('');
  /** Dépôt ouvert, relu dans le registre : un rechargement lui apporte un lien de photo neuf */
  const [openedDepositId, setOpenedDepositId] = useState<string | null>(null);
  const openedDeposit = openedDepositId ? deposits.find(d => d.id === openedDepositId) ?? null : null;
  const setOpenedDeposit = useCallback((deposit: DepositRecord | null) => setOpenedDepositId(deposit?.id ?? null), []);
  const [lastDepositId, setLastDepositId] = useState<string | null>(null);

  const chargerPoste = useCallback(async () => {
    const [registre, alertes] = await Promise.all([commissariat.registre(), commissariat.alertes()]);
    setDeposits(registre.map(versDepot));
    setUrgentAlerts(alertes.map(versAlerte));
  }, []);

  const alertActions: AlertActions = {
    onCreate: async ({ documentType, ownerName, reason, severity, stolen }) => {
      const alerte = await commissariat.creerAlerte({
        type_document: documentType,
        nom_proprietaire: ownerName,
        motif: reason,
        gravite: severity,
        est_vol: stolen,
      });
      setUrgentAlerts(prev => [versAlerte(alerte), ...prev]);
    },
    onMarkFound: async id => {
      const alerte = await commissariat.localiserAlerte(id);
      setUrgentAlerts(prev => prev.map(a => (a.id === id ? versAlerte(alerte) : a)));
    },
  };

  // Le code de retrait n'est connu que du propriétaire : le guichet s'ouvre vide
  const handOverDeposit = () => {
    setOpenedDeposit(null);
    setCommissariatStep('validation');
    setCommissariatTab('workflow');
  };

  // La session agent est indépendante : le compte citoyen du navigateur reste connecté
  const connecterAgent = async (profil: ApiAgent) => {
    setAgent(profil);
    setCommissariatTab('dashboard');
    try {
      await chargerPoste();
    } catch (error) {
      setAppNotice({ tone: 'error', text: errorText(error) });
    }
  };

  const deconnecterAgent = async () => {
    await compte.deconnexion('agent').catch(() => undefined);
    void viderCachesApplication();
    setAgent(null);
    setDeposits([]);
    setUrgentAlerts([]);
  };

  // ---------------------------------------------------------------- session

  /** Profil non chargé à cause du réseau : la session est gardée, on réessaie */
  const [sessionLoadFailed, setSessionLoadFailed] = useState(false);

  /**
   * Reprend la session citoyen enregistrée. Seul un refus du serveur la ferme
   * (le client l'a déjà fait sur un 401) ; une coupure réseau la conserve.
   */
  const reprendreSessionCitoyen = useCallback(async () => {
    if (!estConnecte()) {
      setSessionChecked(true);
      return;
    }
    let user: User;
    try {
      user = versUtilisateur(await compte.profil());
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) enregistrerJetons(null);
      else if (estConnecte()) setSessionLoadFailed(true);
      setSessionChecked(true);
      return;
    }
    setCurrentUser(user);
    setSessionLoadFailed(false);
    setSessionChecked(true);
    try {
      await chargerEspace(user);
    } catch (error) {
      setAppNotice({ tone: 'error', text: errorText(error) });
    }
  }, [chargerEspace]);

  const reprendreSessionAgent = useCallback(async () => {
    if (!estConnecte('agent')) return;
    try {
      const profil = await commissariat.moi();
      // Mot de passe provisoire pas encore changé : l'agent repasse par l'écran de connexion
      if (profil.mot_de_passe_provisoire) {
        enregistrerJetons(null, 'agent');
        return;
      }
      setAgent(profil);
    } catch (error) {
      // Compte sans accès au guichet ; un 401 a déjà fermé la session
      if (error instanceof ApiError && error.status === 403) enregistrerJetons(null, 'agent');
      return;
    }
    await chargerPoste().catch(() => undefined);
  }, [chargerPoste]);

  // Au chargement : reprise des sessions enregistrées (citoyen et agent, indépendantes)
  useEffect(() => {
    quandSessionExpiree(espace => {
      if (espace === 'agent') {
        setAgent(null);
        setDeposits([]);
        setUrgentAlerts([]);
      } else {
        setCurrentUser(null);
        viderEspace();
      }
      setAppNotice({ tone: 'info', text: 'Votre session a expiré. Reconnectez-vous.' });
    });
    // Connexion ou déconnexion dans un autre onglet
    quandSessionChangeAilleurs((espace, connecte) => {
      if (espace === 'agent') {
        if (connecte) void reprendreSessionAgent();
        else {
          setAgent(null);
          setDeposits([]);
          setUrgentAlerts([]);
        }
        return;
      }
      if (connecte) {
        setIsOtpOpen(false);
        void reprendreSessionCitoyen();
      } else {
        setCurrentUser(null);
        setSessionLoadFailed(false);
        viderEspace();
        setAppNotice({ tone: 'info', text: 'Vous vous êtes déconnecté dans un autre onglet.' });
      }
    });
    void reprendreSessionAgent();
    void reprendreSessionCitoyen();
  }, [reprendreSessionCitoyen, reprendreSessionAgent]);

  // Le réseau revient : on recharge le profil resté en attente
  useEffect(() => {
    if (!sessionLoadFailed) return;
    const retry = () => void reprendreSessionCitoyen();
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [sessionLoadFailed, reprendreSessionCitoyen]);

  // Lien vers l'espace sans être connecté : connexion d'abord, puis retour à cet écran
  useEffect(() => {
    const needsAccount = SPACE_SECTIONS.includes(activeSection) || activeSection === 'supervision';
    // Session gardée mais profil non chargé (réseau) : pas de nouvelle connexion, l'écran propose de réessayer
    if (!sessionChecked || currentUser || !needsAccount || estConnecte()) return;
    setReturnSection(activeSection);
    setActiveSectionState('home');
    window.history.replaceState(null, '', '/');
    setOtpDefaultMode('login');
    setIsOtpOpen(true);
  }, [sessionChecked, currentUser, activeSection, sessionLoadFailed]);

  const handleTriggerAuth = (mode: 'login' | 'register' = 'login') => {
    setOtpDefaultMode(mode);
    setIsOtpOpen(true);
  };

  /**
   * « C'est ma pièce » : avec la perte indiquée, sinon avec une de mes pertes du même type.
   * Sans perte, la personne la déclare d'abord : la recherche qui suit lui propose la pièce.
   */
  const claim = async (request: PendingClaim, pertes: ApiPerte[], user: User) => {
    const askToDeclare = () => {
      setDeclareDocType(request.docType);
      setAppNotice({
        tone: 'info',
        text: 'Décrivez d’abord votre perte : la personne qui a trouvé la pièce pourra vérifier qu’elle est à vous.',
      });
      goTo('declare-lost');
    };

    // Perte désignée, sinon toutes mes pertes en recherche de ce type, la plus récente d'abord
    const candidates = request.lossId
      ? [request.lossId]
      : pertes
          .filter(p => p.statut === 'en_recherche' && p.type_document_detail.slug === request.docType)
          .map(p => String(p.id));

    if (candidates.length === 0) {
      askToDeclare();
      return;
    }

    let lastError: unknown = null;
    for (const lossId of candidates) {
      try {
        await dossiers.reclamer(request.foundDecId, lossId);
        await chargerEspace(user);
        setAppNotice({ tone: 'success', text: 'Demande envoyée. Vous serez prévenu dès que la personne répond.' });
        goTo('space-matches');
        return;
      } catch (error) {
        lastError = error;
        // Seul un problème de déclaration justifie d'essayer la suivante
        if (!errorText(error).includes('déclaration de perte')) break;
      }
    }

    // Aucune de mes pertes n'est utilisable (déjà prise par un autre dossier) : on en déclare une nouvelle
    if (!request.lossId && lastError && errorText(lastError).includes('déclaration de perte')) {
      askToDeclare();
      return;
    }
    setAppNotice({ tone: 'error', text: errorText(lastError) });
    goTo('space-matches');
  };

  const handleDirectClaim = (foundDecId: string, docType?: string) => {
    if (!currentUser) {
      setPendingClaim({ foundDecId, docType });
      handleTriggerAuth('register');
      return;
    }
    void claim({ foundDecId, docType }, lossesAsApi(), currentUser);
  };

  /** Depuis la déclaration de perte, la pièce trouvée et la perte qu'on vient d'enregistrer. */
  const handleClaimAfterDeclaration = (foundDecId: string, lossId: string) => {
    if (!currentUser) {
      setPendingClaim({ foundDecId, lossId });
      handleTriggerAuth('register');
      return;
    }
    void claim({ foundDecId, lossId }, [], currentUser);
  };

  /** Pertes déjà chargées, au format attendu par `claim` (statut et type suffisent). */
  const lossesAsApi = (): ApiPerte[] =>
    lossDeclarations.map(
      l =>
        ({
          id: Number(l.id),
          statut: l.status === 'En recherche' ? 'en_recherche' : 'cloture',
          type_document_detail: { slug: l.documentTypeId },
        }) as ApiPerte
    );

  const handleLoginSuccess = async (user: User, rattachees: number) => {
    setCurrentUser(user);

    // L'espace s'ouvre tout de suite (squelette), sans laisser l'accueil affiché pendant le chargement
    const versEspace = !pendingClaim && activeSection !== 'declare-found' && activeSection !== 'declare-lost';
    if (versEspace) {
      setEspaceEnChargement(true);
      setActiveSection(returnSection ?? 'space');
      setReturnSection(null);
      window.scrollTo({ top: 0 });
    }

    let pertes: ApiPerte[] = [];
    try {
      pertes = await chargerEspace(user);
    } catch (error) {
      setAppNotice({ tone: 'error', text: errorText(error) });
    } finally {
      setEspaceEnChargement(false);
    }

    if (rattachees > 0) {
      setMergeNotice(
        rattachees > 1 ? `Nous avons retrouvé vos ${rattachees} déclarations.` : 'Nous avons retrouvé votre déclaration.'
      );
    }

    // La personne venait de cliquer « c'est ma pièce » : on envoie la demande d'accès
    if (pendingClaim) {
      const request = pendingClaim;
      setPendingClaim(null);
      await claim(request, pertes, user);
      return;
    }

    // Après connexion depuis une page de déclaration, on y reste ; sinon l'espace est déjà ouvert
  };

  /** Profil modifié : un nom ou une pièce changés font revérifier l'identité */
  const handleUserUpdated = (user: User) => {
    if (currentUser?.idVerified && !user.idVerified) {
      setAppNotice({ tone: 'info', text: 'Votre identité sera revérifiée avant votre prochain retrait.' });
    }
    setCurrentUser(user);
  };

  /** Compte supprimé (jetons déjà effacés) : retour à l'accueil, sans rien garder sur l'appareil */
  const handleAccountDeleted = () => {
    void viderCachesApplication();
    setCurrentUser(null);
    viderEspace();
    setActiveSection('home');
    window.scrollTo({ top: 0 });
    setAppNotice({ tone: 'success', text: 'Votre compte a été supprimé.' });
  };

  const handleLogout = async () => {
    await compte.deconnexion().catch(() => undefined);
    void viderCachesApplication();
    setCurrentUser(null);
    viderEspace();
    setActiveSection('home');
  };

  // ---------------------------------------------------------------- consentement aux CGU

  /** Connecté : l'accord aux CGU en vigueur est enregistré sur le serveur */
  const consent = currentUser ? etatConsentement(currentUser.cguVersion, currentUser.cguCurrentVersion) : 'ok';
  const [consentSending, setConsentSending] = useState(false);
  const [consentError, setConsentError] = useState('');

  const envoyerConsentement = useCallback(async (version: string) => {
    setConsentSending(true);
    setConsentError('');
    try {
      const reponse = await compte.consentir(version);
      enregistrerAcceptationLocale(version);
      setCurrentUser(user => (user ? { ...user, cguVersion: reponse?.version ?? version } : user));
    } catch (error) {
      setConsentError(errorText(error));
    } finally {
      setConsentSending(false);
    }
  }, []);

  // À la connexion : un accord donné dans ce navigateur pour la version en vigueur est envoyé au serveur
  useEffect(() => {
    if (!currentUser?.cguCurrentVersion || consent === 'ok') return;
    if (versionAccepteeLocalement() === currentUser.cguCurrentVersion) void envoyerConsentement(currentUser.cguCurrentVersion);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id, currentUser?.cguCurrentVersion]);

  // Accord donné (bandeau ou page légale) pendant qu'on est connecté
  useEffect(() => {
    const version = currentUser?.cguCurrentVersion;
    if (!version || consent === 'ok') return;
    const onAccept = () => void envoyerConsentement(version);
    window.addEventListener(CGU_ACCEPTED_EVENT, onAccept);
    return () => window.removeEventListener(CGU_ACCEPTED_EVENT, onAccept);
  }, [currentUser?.cguCurrentVersion, consent, envoyerConsentement]);

  // Décharge : le propriétaire a scanné le QR du guichet avec son téléphone
  useEffect(() => {
    if (!dechargeToken) return;
    if (!currentUser) {
      if (!isOtpOpen) {
        setAppNotice({ tone: 'info', text: 'Connectez-vous pour signer la décharge et récupérer votre pièce.' });
        handleTriggerAuth('login');
      }
      return;
    }
    const jeton = dechargeToken;
    setDechargeToken(null);
    dossiers
      .signerDecharge(jeton)
      .then(reponse => {
        setAppNotice({ tone: 'success', text: reponse.message });
        void chargerEspace(currentUser);
      })
      .catch(error => setAppNotice({ tone: 'error', text: errorText(error) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dechargeToken, currentUser]);

  // Retour du payeur après le paiement chez son opérateur
  useEffect(() => {
    if (!paymentReference) return;
    if (!currentUser) {
      if (sessionChecked && !estConnecte() && !isOtpOpen) {
        setAppNotice({ tone: 'info', text: 'Connectez-vous pour voir le résultat de votre paiement.' });
        handleTriggerAuth('login');
      }
      return;
    }
    const reference = paymentReference;
    const user = currentUser;
    setPaymentReference(null);
    setAppNotice({ tone: 'info', text: 'Vérification de votre paiement…' });

    const verifier = async (essai: number) => {
      try {
        const { statut } = await paiements.verifier(reference);
        if (statut === 'en_attente' && essai < RETOUR_PAIEMENT_ESSAIS) {
          paymentTimer.current = window.setTimeout(() => void verifier(essai + 1), RETOUR_PAIEMENT_INTERVALLE);
          return;
        }
        if (statut === 'reussi') {
          setAppNotice({ tone: 'success', text: 'Paiement confirmé. Merci !' });
        } else if (statut === 'echoue') {
          setAppNotice({ tone: 'error', text: "Le paiement n'a pas abouti. Vous pouvez réessayer depuis votre espace." });
        } else if (statut === 'doublon') {
          setAppNotice({
            tone: 'info',
            text: "Ce paiement avait déjà été réglé. L'équipe KLATA va vous contacter pour rembourser le montant payé en double.",
          });
        } else {
          setAppNotice({
            tone: 'info',
            text: "Votre paiement est en cours de confirmation par l'opérateur. Vous serez prévenu dès qu'il sera validé.",
          });
        }
        await chargerEspace(user);
      } catch (error) {
        setAppNotice({ tone: 'error', text: errorText(error) });
      }
    };
    void verifier(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paymentReference, currentUser, sessionChecked]);

  // Nouvelles notifications : vérifiées chaque minute tant que la personne est connectée
  useEffect(() => {
    if (!currentUser) return;
    const timer = setInterval(() => void chargerNotifications(), 60_000);
    return () => clearInterval(timer);
  }, [currentUser, chargerNotifications]);

  // Nettoyage de l'ancre des pages légales
  React.useEffect(() => {
    if (activeSection === 'legal') return;
    if (legalTabFromHash(window.location.hash)) setLegalHash(null);
  }, [activeSection]);

  // En quittant la déclaration, le type présélectionné est oublié
  useEffect(() => {
    if (activeSection !== 'declare-lost') setDeclareDocType(undefined);
  }, [activeSection]);

  /** Demandes d'accès que j'ai à traiter sur les pièces que j'ai trouvées */
  const pendingDemandesCount = myFinderDossiers(demandes, currentUser).filter(d => d.status === 'pending').length;

  /** Récompenses en attente de la remise des pièces au commissariat */
  const pendingEscrowAmount = wallet?.upcoming ?? 0;

  const isStandalonePage = [
    'commissariat',
    'declare-lost',
    'declare-found',
    'space-requests',
    'space-matches',
    'space-wallet',
    'space-withdraw',
    'space-payments',
    'space-pay',
    'space-notifications',
    'space-lost',
    'space-found',
    'space-account',
    'space-settings',
  ].includes(activeSection);

  const agentInfo = agent
    ? { name: agent.nom, matricule: agent.matricule, grade: agent.grade_libelle, station: agent.commissariat.libelle }
    : null;

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800 flex flex-col selection:bg-indigo-100 selection:text-indigo-900" id="app-root-container">
      
      {/* Navbar component (hidden in Espace Commissariat) */}
      {!isStandalonePage && (
        <Navbar
          currentUser={currentUser}
          onLogout={handleLogout}
          onTriggerAuth={handleTriggerAuth}
          activeSection={activeSection}
          setActiveSection={setActiveSection}
          pendingDemandesCount={pendingDemandesCount}
          pendingEscrowAmount={pendingEscrowAmount}
          unreadNotifications={notificationList.filter(n => !n.is_read).length}
        />
      )}

      {appNotice && (
        <div
          className={`sticky top-0 z-40 px-4 py-3 text-sm ${
            appNotice.tone === 'error'
              ? 'bg-rose-50 text-rose-900 border-b border-rose-200'
              : appNotice.tone === 'success'
                ? 'bg-emerald-50 text-emerald-900 border-b border-emerald-200'
                : 'bg-indigo-50 text-indigo-900 border-b border-indigo-200'
          }`}
          role={appNotice.tone === 'error' ? 'alert' : 'status'}
        >
          <div className="max-w-3xl mx-auto flex items-start gap-3">
            {appNotice.tone === 'success' ? (
              <CheckCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
            ) : (
              <Info className="w-5 h-5 shrink-0" aria-hidden="true" />
            )}
            <p className="flex-1">{appNotice.text}</p>
            <button type="button" onClick={() => setAppNotice(null)} className="p-1 -m-1 cursor-pointer" aria-label="Fermer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Layout with soft fades */}
      <main className="flex-grow">
        {/* Un écran qui ne se charge pas n'efface jamais la page : la navigation reste, avec « Réessayer » */}
        <ErrorBoundary resetKey={activeSection} onHome={isStandalonePage ? () => goTo(currentUser ? 'space' : 'home') : undefined}>
        <Suspense
          fallback={
            SPACE_SECTIONS.includes(activeSection) ? (
              <SqueletteEspace />
            ) : (
              <div className="flex justify-center py-24" role="status" aria-label="Chargement">
                <span className="w-8 h-8 border-[3px] border-indigo-200 border-t-indigo-600 rounded-full animate-spin" />
              </div>
            )
          }
        >
        {activeSection === 'home' && (
          <div className="animate-fade-in">
            <HomePage
              onTriggerAuth={handleTriggerAuth}
              setActiveSection={setActiveSection}
              testimonials={testimonials}
              onDirectClaim={handleDirectClaim}
              isLoggedIn={!!currentUser}
              onOpenTerms={() => openLegalPage('cgu')}
            />
          </div>
        )}

        {activeSection === 'legal' && (
          <LegalPage
            tab={legalTab}
            onTabChange={changeLegalTab}
            onBack={() => {
              setLegalHash(null);
              setActiveSection(legalReturnSection);
              window.scrollTo({ top: 0 });
            }}
          />
        )}

        {activeSection === 'how-it-works' && (
          <div className="animate-fade-in" id="view-how-it-works">
            <HowItWorks />
          </div>
        )}

        {activeSection === 'about' && (
          <div className="animate-fade-in">
            <AboutPage
              onSearch={() => {
                setActiveSection('home');
                window.scrollTo({ top: 0 });
                setTimeout(() => document.getElementById('hero-search-input')?.focus(), 400);
              }}
              onDeclareFound={() => {
                setActiveSection('declare-found');
                window.scrollTo({ top: 0 });
              }}
            />
          </div>
        )}

        {activeSection === 'pricing' && (
          <div className="animate-fade-in" id="view-pricing">
            <PricingGrid />
          </div>
        )}

        {activeSection === 'tracking' && (
          <div className="animate-fade-in" id="view-tracking">
            <TrackingView
              onTriggerAuth={handleTriggerAuth}
              setActiveSection={setActiveSection}
              currentUser={currentUser}
              onDirectClaim={handleDirectClaim}
            />
          </div>
        )}

        {(activeSection === 'declare-lost' || activeSection === 'declare-found') && (
          <div className="animate-fade-in" id="view-declare">
            <DeclarationForm
              key={`${activeSection}-${declareDocType ?? ''}`}
              mode={activeSection === 'declare-found' ? 'INVENTEUR' : 'PERDANT'}
              initialDocType={declareDocType}
              backLabel={currentUser ? 'Retour à mon espace' : "Retour à l'accueil"}
              onBack={() => {
                setActiveSection(currentUser ? 'space' : 'home');
                window.scrollTo({ top: 0 });
              }}
              currentUser={currentUser}
              onTriggerAuth={handleTriggerAuth}
              onDeclared={() => void rafraichir()}
              onClaim={handleClaimAfterDeclaration}
            />
          </div>
        )}

        {SPACE_SECTIONS.includes(activeSection) && currentUser && espaceEnChargement && <SqueletteEspace />}

        {SPACE_SECTIONS.includes(activeSection) && currentUser && !espaceEnChargement && (
          <div className="animate-fade-in" id="view-space">
            <MySpace
              view={
                activeSection === 'space-requests'
                  ? 'requests'
                  : activeSection === 'space-matches'
                    ? 'matches'
                    : activeSection === 'space-wallet'
                      ? 'wallet'
                      : activeSection === 'space-withdraw'
                        ? 'withdraw'
                        : activeSection === 'space-payments'
                          ? 'payments'
                          : activeSection === 'space-pay'
                            ? 'pay'
                            : activeSection === 'space-notifications'
                              ? 'notifications'
                              : activeSection === 'space-lost'
                                ? 'lost'
                                : activeSection === 'space-found'
                                  ? 'found'
                                  : activeSection === 'space-account'
                                    ? 'account'
                                    : activeSection === 'space-settings'
                                      ? 'settings'
                                      : 'home'
              }
              onBack={() => {
                setActiveSection(activeSection === 'space-withdraw' ? 'space-wallet' : 'space');
                window.scrollTo({ top: 0 });
              }}
              onOpenLegal={() => openLegalPage('cgu')}
              onLogout={handleLogout}
              currentUser={currentUser}
              demandes={demandes}
              setDemandes={setDemandes}
              lossDeclarations={lossDeclarations}
              foundDeclarations={foundDeclarations}
              withdrawals={withdrawals}
              setWithdrawals={setWithdrawals}
              payingDemandeId={payingDemandeId}
              onStartPayment={(id) => {
                setPayingDemandeId(id);
                setActiveSection('space-pay');
                window.scrollTo({ top: 0 });
              }}
              setActiveSection={setActiveSection}
              stations={stations}
              onReloadStations={chargerPostes}
              wallet={wallet}
              onRefresh={rafraichir}
              pendingMatches={pendingMatches}
              notifications={notificationList}
              onReadNotifications={() => void lireNotifications()}
              onUserUpdated={handleUserUpdated}
              onAccountDeleted={handleAccountDeleted}
              onClaim={handleClaimAfterDeclaration}
              notice={mergeNotice}
              onDismissNotice={() => setMergeNotice('')}
            />
          </div>
        )}

        {/* Session en cours de reprise : la forme de l'espace plutôt qu'une page blanche */}
        {SPACE_SECTIONS.includes(activeSection) && !currentUser && !sessionLoadFailed && estConnecte() && <SqueletteEspace />}

        {(SPACE_SECTIONS.includes(activeSection) || activeSection === 'supervision') && !currentUser && sessionLoadFailed && (
          <div className="max-w-md mx-auto my-12 sm:my-16 px-4" role="alert" id="space-offline">
            <div className="p-6 bg-white border border-slate-200 rounded-3xl text-center space-y-4">
              <p className="font-semibold text-slate-900">Connexion impossible, réessayez</p>
              <p className="text-sm text-slate-600">
                Votre espace n’a pas pu être chargé. Vous restez connecté : vérifiez votre réseau, puis réessayez.
              </p>
              <button
                type="button"
                onClick={() => void reprendreSessionCitoyen()}
                className="min-h-11 px-4 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 cursor-pointer"
              >
                Réessayer
              </button>
            </div>
          </div>
        )}

        {activeSection === 'supervision' && currentUser && (
          <div className="animate-fade-in">
            {currentUser.isStaff ? (
              <SupervisionPage onBack={() => goTo('space')} />
            ) : (
              <p className="max-w-xl mx-auto my-16 p-6 text-center bg-white border border-slate-200 rounded-3xl text-slate-700">
                Cette page est réservée à l'équipe KLATA.
              </p>
            )}
          </div>
        )}

        {activeSection === 'commissariat' && (
          <div className="animate-fade-in text-left" id="view-commissariat">
            {!agentInfo ? (
              <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-10">
                <CommissariatLogin
                  onLoginSuccess={profil => void connecterAgent(profil)}
                  onBackToHome={() => goTo('home')}
                />
              </div>
            ) : (
              <CommissariatShell
                tab={commissariatTab}
                onTabChange={(tab) => {
                  setCommissariatTab(tab);
                  if (tab === 'workflow') setCommissariatStep('validation');
                  if (tab === 'dashboard' || tab === 'register') void chargerPoste().catch(() => undefined);
                }}
                agent={agentInfo}
                onLogout={() => void deconnecterAgent()}
                panels={<StationsRail stations={stationCards} />}
              >
                {commissariatTab === 'dashboard' && (
                  <AgentDashboard
                    deposits={deposits}
                    alerts={urgentAlerts}
                    highlightId={lastDepositId}
                    onOpenDeposit={setOpenedDeposit}
                    onHandOver={handOverDeposit}
                    onGoToRegister={() => setCommissariatTab('register')}
                    onGoToDepot={() => setCommissariatTab('depot')}
                    alertActions={alertActions}
                    mobilePanels={<StationsRail tone="light" stations={stationCards} />}
                  />
                )}

                {commissariatTab === 'register' && <InventoryPanel deposits={deposits} />}

                {commissariatTab === 'register' && (
                  <RegisterTable
                    deposits={deposits}
                    query={registerQuery}
                    onQueryChange={setRegisterQuery}
                    onOpen={setOpenedDeposit}
                    onHandOver={handOverDeposit}
                    highlightId={lastDepositId}
                  />
                )}

                {commissariatTab === 'depot' && (
                  <DepotForm
                    onGoToRegister={() => setCommissariatTab('register')}
                    onDepositSuccess={(depot) => {
                      const record = versDepot(depot);
                      setDeposits((prev) => [record, ...prev.filter(d => d.id !== record.id)]);
                      setLastDepositId(record.id);
                      setRegisterQuery('');
                    }}
                  />
                )}

                {commissariatTab === 'workflow' && (
                  commissariatStep === 'validation' ? (
                    <AgentValidationPanel
                      onRestituted={(data) => {
                        setRestitution({ docName: data.docName, date: data.dateRestitution });
                        setCommissariatStep('cloture');
                        void chargerPoste().catch(() => undefined);
                      }}
                    />
                  ) : (
                    <RestitutionConfirmation
                      docName={restitution?.docName ?? ''}
                      dateRestitution={restitution?.date || new Date().toLocaleString('fr-FR')}
                      onClose={() => {
                        setCommissariatStep('validation');
                        setCommissariatTab('register');
                      }}
                    />
                  )
                )}
              </CommissariatShell>
            )}

            <AnimatePresence>
              {openedDeposit && (
                <DepositDetail
                  deposit={openedDeposit}
                  onClose={() => setOpenedDeposit(null)}
                  onHandOver={handOverDeposit}
                  onRenouvelerPhoto={chargerPoste}
                />
              )}
            </AnimatePresence>
          </div>
        )}

        </Suspense>
        </ErrorBoundary>
      </main>

      {/* Pied de page : pages publiques des visiteurs (connexion et inscription s'ouvrent par-dessus l'accueil) */}
      {SECTIONS_AVEC_PIED_DE_PAGE.includes(activeSection) && !currentUser && !estConnecte() && (
      <footer className="bg-indigo-900 text-indigo-100/70" id="main-footer">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
            <div className="md:col-span-5 space-y-4">
              <Logo tone="dark" />
              <p className="text-sm leading-relaxed max-w-sm">
                Le tiers de confiance pour restituer en sécurité les pièces d'identité et documents égarés en Côte d'Ivoire.
              </p>
            </div>

            <div className="md:col-span-4">
              <h2 className="text-sm font-semibold text-white mb-4">Légal & sécurité</h2>
              <ul className="space-y-1 text-sm">
                {([
                  ['privacy', 'Protection des données personnelles', 'footer-link-privacy'],
                  ['cgu', "Conditions générales d'utilisation", 'footer-link-cgu'],
                  ['antifraud', 'Politique anti-fraude (Art. 385)', 'footer-link-antifraud'],
                ] as const).map(([tab, label, id]) => (
                  <li key={tab}>
                    <button
                      onClick={() => openLegalPage(tab)}
                      className="min-h-9 hover:text-white transition-colors cursor-pointer text-left"
                      id={id}
                    >
                      {label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="md:col-span-3">
              <h2 className="text-sm font-semibold text-white mb-4">KLATA</h2>
              <button
                onClick={() => {
                  setActiveSection('about');
                  window.scrollTo({ top: 0 });
                }}
                className="min-h-9 text-sm hover:text-white transition-colors cursor-pointer block"
              >
                À propos de nous
              </button>

              <h2 className="text-sm font-semibold text-white mt-6 mb-4">Administration</h2>
              <button
                onClick={() => {
                  setActiveSection('commissariat');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="min-h-9 text-sm hover:text-white transition-colors cursor-pointer"
              >
                Espace Commissariat
              </button>
            </div>
          </div>

          <div className="mt-12 pt-6 border-t border-white/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-indigo-100/50">
            <p>
              © 2026 KLATA. Tous droits réservés. Données de localisation{' '}
              <a href={OSM_COPYRIGHT_URL} target="_blank" rel="noopener noreferrer" className="underline hover:text-white">
                {OSM_ATTRIBUTION}
              </a>
              .
            </p>
            <p id="footer-payments">Paiements sécurisés via Orange Money, MTN MoMo et Wave</p>
          </div>
        </div>
      </footer>
      )}

      {/* Espace : onglets en bas de l'écran sur téléphone (sauf pendant un paiement ou un retrait) */}
      {currentUser && SPACE_SECTIONS.includes(activeSection) && !['space-pay', 'space-withdraw'].includes(activeSection) && (
        <>
          <div className="h-20 md:hidden" aria-hidden="true" />
          <BarreOnglets activeSection={activeSection} onNavigate={goTo} badgeAccueil={pendingDemandesCount} />
        </>
      )}

      {/* OTP Authentication Modal popup */}
      {/* Chargée à la première ouverture, avec sa propre limite d'erreur */}
      {otpMounted && (
        <ErrorBoundary
          resetKey={isOtpOpen}
          fallback={props => (isOtpOpen ? <OtpLoadError {...props} onClose={() => setIsOtpOpen(false)} /> : null)}
        >
          <Suspense fallback={isOtpOpen ? <OtpLoading /> : null}>
            <OTPAuthModal
              isOpen={isOtpOpen}
              onClose={() => setIsOtpOpen(false)}
              onLoginSuccess={(user, rattachees) => void handleLoginSuccess(user, rattachees)}
              defaultMode={otpDefaultMode}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {/* Bannière de Consentement d'accueil (CGU) */}
      {activeSection !== 'legal' && (
        <TermsConsentBanner
          onOpenFullTerms={openLegalPage}
          account={
            currentUser?.cguCurrentVersion && consent !== 'ok'
              ? { state: consent, version: currentUser.cguCurrentVersion, sending: consentSending, error: consentError }
              : null
          }
          hidden={!!currentUser?.cguCurrentVersion && consent === 'ok'}
        />
      )}

    </div>
  );
}

/** Modale de connexion en cours de téléchargement */
function OtpLoading() {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40" role="status" aria-label="Chargement">
      <span className="w-8 h-8 border-[3px] border-white/40 border-t-white rounded-full animate-spin" />
    </div>
  );
}

/** La modale de connexion n'a pas pu se télécharger */
function OtpLoadError({ horsLigne, reessayer, onClose }: ErrorFallbackProps & { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="otp-error-title"
        className="w-full max-w-sm p-6 bg-white rounded-3xl text-center space-y-4 shadow-xl"
      >
        <p id="otp-error-title" className="font-semibold text-slate-900">
          {horsLigne ? 'Vous êtes hors ligne' : 'La connexion n’a pas pu s’ouvrir'}
        </p>
        <p className="text-sm text-slate-600">Vérifiez votre réseau, puis réessayez.</p>
        <div className="flex flex-col xs:flex-row gap-2 justify-center">
          <button
            type="button"
            autoFocus
            onClick={reessayer}
            className="min-h-11 px-4 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 cursor-pointer"
          >
            Réessayer
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 px-4 rounded-xl border border-slate-200 text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
