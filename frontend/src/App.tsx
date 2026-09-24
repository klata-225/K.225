/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { AnimatePresence } from 'motion/react';
import Navbar from './components/Navbar';
import HomePage from './pages/HomePage';
import Logo from './components/ui/Logo';
import HowItWorks from './components/HowItWorks';
import PricingGrid from './components/PricingGrid';
import DeclarationForm from './components/DeclarationForm';
import OTPAuthModal from './components/OTPAuthModal';
import TrackingView from './components/TrackingView';
import DepotForm from './components/DepotForm';
import { depositDays, depositDeadline } from './components/inventor/depositSlots';
import { STATION_OPTIONS } from './components/commissariat/stations';
import ReclamationForm from './components/ReclamationForm';
import AgentValidationPanel from './components/AgentValidationPanel';
import RestitutionConfirmation from './components/RestitutionConfirmation';
import AgentDashboard from './components/AgentDashboard';
import CommissariatLogin from './components/CommissariatLogin';
import CommissariatShell from './components/commissariat/CommissariatShell';
import StationsRail from './components/commissariat/StationsRail';
import { INITIAL_ALERTS, UrgentRequest } from './components/commissariat/alerts';
import AlertsPanel from './components/commissariat/AlertsPanel';
import RegisterTable from './components/commissariat/RegisterTable';
import DepositDetail from './components/commissariat/DepositDetail';
import { CommissariatTab } from './components/commissariat/CommissariatShell';
import { DepositRecord, INITIAL_DEPOSITS } from './components/commissariat/register';
import { Withdrawal } from './components/inventor/withdrawals';
import LegalPage from './pages/LegalPage';
import AboutPage from './pages/AboutPage';
import { LegalTab, legalTabFromHash, setLegalHash } from './content/legal';
import TermsConsentBanner from './components/TermsConsentBanner';
import { User, DeclarationPerte, DeclarationDecouverte, Demande, Testimonial } from './types';
import { samePhone, myOwnerDossiers, myFinderDossiers } from './lib/dossiers';
import MySpace from './components/space/MySpace';
import { DOCUMENT_CONFIGS, getDocumentPricing, INITIAL_LOSS_DECLARATIONS, INITIAL_FOUND_DECLARATIONS, INITIAL_TESTIMONIALS } from './data';
import { ShieldCheck, ArrowRight, HeartHandshake, UserPlus, Info, PlusCircle, CheckCircle, Search, Clock, ListCollapse, Sparkles, Eye, Shield, LogOut, ArrowLeft } from 'lucide-react';

// Comptes de démonstration : un seul type de compte, plus de rôle
const DEMO_ACCOUNTS: User[] = [
  {
    id: 'user-perdant-demo',
    phone: '+225 07 45 21 11 89',
    fullName: 'Koffi Konan Jean-Pierre',
    city: 'Abidjan',
    isVerified: true,
    avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=KoffiKonan',
  },
  {
    id: 'user-inventeur-demo',
    phone: '+225 01 02 03 04 05',
    fullName: 'Amadou Diallo',
    city: 'Abidjan',
    isVerified: true,
    avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=AmadouDiallo',
  },
];

/** Les écrans de l'espace personnel : un seul espace, quels que soient mes dossiers. */
const SPACE_SECTIONS = [
  'space',
  'space-requests',
  'space-matches',
  'space-wallet',
  'space-withdraw',
  'space-payments',
  'space-pay',
];

// Rendez-vous et délai du dossier de démonstration
const DEMO_PLAN = depositDays()[1];
const DEMO_DEADLINE = depositDeadline();

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const initialLegalTab = legalTabFromHash(window.location.hash);
  const [activeSection, setActiveSection] = useState<string>(initialLegalTab ? 'legal' : 'home');
  const [isOtpOpen, setIsOtpOpen] = useState(false);
  const [otpDefaultMode, setOtpDefaultMode] = useState<'login' | 'register'>('login');
  /** Comptes déjà ouverts : un numéro ne peut pas en avoir deux */
  const [accounts, setAccounts] = useState<User[]>(DEMO_ACCOUNTS);
  /** Message affiché après le rattachement des déclarations au compte */
  const [mergeNotice, setMergeNotice] = useState('');
  const [pendingDirectClaimId, setPendingDirectClaimId] = useState<string | null>(null);
  const [legalTab, setLegalTab] = useState<LegalTab>(initialLegalTab ?? 'cgu');
  const [legalReturnSection, setLegalReturnSection] = useState('home');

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

  // États pour la simulation du workflow Commissariat
  const [commissariatAgent, setCommissariatAgent] = useState<{ name: string; matricule: string; grade: string; station: string } | null>(null);
  const [commissariatStep, setCommissariatStep] = useState<'validation' | 'cloture'>('validation');
  const [commissariatTab, setCommissariatTab] = useState<CommissariatTab>('dashboard');
  const [demoCode, setDemoCode] = useState('7B9E3A');
  const [demoDocName, setDemoDocName] = useState("Carte Nationale d'Identité");
  const [demoOwnerName, setDemoOwnerName] = useState('Kouamé Konan Yao');
  const [demoDate, setDemoDate] = useState('');
  const [urgentAlerts, setUrgentAlerts] = useState<UrgentRequest[]>(INITIAL_ALERTS);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [payingDemandeId, setPayingDemandeId] = useState<string | null>(null);
  const [deposits, setDeposits] = useState<DepositRecord[]>(INITIAL_DEPOSITS);
  const [registerQuery, setRegisterQuery] = useState('');
  const [openedDeposit, setOpenedDeposit] = useState<DepositRecord | null>(null);
  const [lastDepositId, setLastDepositId] = useState<string | null>(null);
  const [guichetPrefill, setGuichetPrefill] = useState('');

  // Ouvre le guichet de remise sur une pièce précise du registre
  const handOverDeposit = (deposit: DepositRecord) => {
    setOpenedDeposit(null);
    setGuichetPrefill(deposit.code);
    setCommissariatStep('validation');
    setCommissariatTab('workflow');
  };

  // Declarations states
  const [lossDeclarations, setLossDeclarations] = useState<DeclarationPerte[]>(INITIAL_LOSS_DECLARATIONS);
  const [foundDeclarations, setFoundDeclarations] = useState<DeclarationDecouverte[]>(INITIAL_FOUND_DECLARATIONS);
  const [testimonials, setTestimonials] = useState<Testimonial[]>(INITIAL_TESTIMONIALS);

  const handleAddTestimonial = (testimonial: Omit<Testimonial, 'id' | 'date'>) => {
    const newTestimonial: Testimonial = {
      ...testimonial,
      id: `testi-${Date.now()}`,
      date: new Date().toLocaleDateString('fr-FR')
    };
    setTestimonials(prev => [newTestimonial, ...prev]);
  };

  // Demandes states
  const [demandes, setDemandes] = useState<Demande[]>([
    {
      id: 'demande-4',
      foundDecId: 'decouverte-1',
      docName: "Carte Nationale d'Identité (CNI)",
      ownerName: 'Kouamé Konan Yao',
      ownerLastName: 'KOUAMÉ',
      ownerFirstName: 'Konan Yao',
      ownerBirthDate: '02/03/1994',
      ownerBirthPlace: 'Bouaké',
      docNumber: 'CI0092482',
      lostPlace: 'Plateau, près de la gare Sotra',
      lostDate: '14/09/2026',
      loserPhone: '+225 07 45 21 11 89',
      status: 'accepted',
      accessGranted: true,
      isPaid: true,
      isConfirmedByLoser: true,
      date: '16/09/2026',
      inventeurCode: 'DEP-540127',
      perdantCode: 'RET-118902',
      inventeurName: 'Amadou Diallo',
      inventeurPhone: '+225 01 02 03 04 05',
      inventeurIdNumber: 'C00214578991',
      foundDescription:
        "Trouvée à terre devant la gare Sotra du Plateau, vers 7 h, en descendant du gbaka. La carte était posée près du kiosque à café, sans portefeuille autour.",
      lostDescription:
        "Perdue le même matin en sortant du gbaka au Plateau. Ma poche arrière était ouverte, je m'en suis rendu compte au bureau vers 9 h.",
      inventeurPaidAmount: 4500,
      klataFeeAmount: 500,
      plannedDepositDate: DEMO_PLAN.date,
      plannedDepositDay: DEMO_PLAN.label,
      plannedDepositDetail: DEMO_PLAN.detail,
      plannedDepositTime: '10:00',
      plannedDepositStation: STATION_OPTIONS[0].name,
      depositDeadlineDate: DEMO_DEADLINE.date,
      depositDeadlineDay: DEMO_DEADLINE.day,
    },
    {
      id: 'demande-5',
      foundDecId: 'decouverte-cmu',
      docName: 'Carte CMU',
      ownerName: 'Koffi Konan Jean-Pierre',
      ownerLastName: 'KOFFI',
      ownerFirstName: 'Konan Jean-Pierre',
      ownerBirthDate: '11/11/1988',
      ownerBirthPlace: 'Daloa',
      docNumber: 'CMU-88421',
      lostPlace: 'CHU de Cocody',
      lostDate: '12/09/2026',
      loserPhone: '+225 07 45 21 11 89',
      status: 'accepted',
      accessGranted: true,
      isPaid: true,
      isDeposited: true,
      isConfirmedByLoser: true,
      date: '13/09/2026',
      inventeurCode: 'DEP-219845',
      perdantCode: 'RET-774310',
      depositCode: 'DEP-219845',
      retrievalCode: 'RET-774310',
      inventeurName: 'Jenniffer Jane',
      inventeurPhone: '+225 07 88 99 10 11',
      commissariatName: STATION_OPTIONS[1].name,
      commissariatAddress: STATION_OPTIONS[1].address,
      depositedAtDate: '16/09/2026',
      depositedAtTime: '14:20',
      inventeurPaidAmount: 4500,
      klataFeeAmount: 500,
    },
    {
      id: 'demande-1',
      foundDecId: 'decouverte-1',
      docName: 'Permis de Conduire',
      ownerName: 'Koffi Konan Jean-Pierre',
      docNumber: 'CI-07-98442',
      lostPlace: 'Abidjan, Plateau (près de la BCEAO)',
      lostDate: '08/07/2026',
      loserPhone: '+225 07 45 21 11 89',
      inventeurPhone: '+225 01 02 03 04 05',
      inventeurName: 'Amadou Diallo',
      status: 'accepted',
      accessGranted: true,
      isPaid: false,
      date: '10/07/2026'
    },
    {
      id: 'demande-2',
      foundDecId: 'decouverte-awa',
      docName: "Carte Nationale d'Identité (CNI)",
      ownerName: 'Awa Coulibaly',
      lostPlace: 'Marché d\'Adjamé, Abidjan',
      lostDate: '09/07/2026',
      loserPhone: '+225 05 89 24 42 22',
      inventeurPhone: '+225 01 02 03 04 05',
      inventeurName: 'Amadou Diallo',
      ownerBirthDate: '15/09/1997',
      ownerBirthPlace: 'Abidjan',
      lostDescription:
        "Mon sac a été ouvert dans le gbaka entre Adjamé et Abobo. J'ai perdu ma CNI et mon carnet de santé.",
      status: 'pending',
      accessGranted: false,
      date: '11/07/2026'
    },
    {
      id: 'demande-3',
      foundDecId: 'decouverte-yao',
      docName: "Passeport Biométrique",
      ownerName: 'Yao Kouassi Stéphane',
      lostPlace: 'Abidjan, Cocody (Riviera 3)',
      lostDate: '05/07/2026',
      loserPhone: '+225 07 12 34 56 78',
      inventeurPhone: '+225 01 02 03 04 05',
      inventeurName: 'Amadou Diallo',
      status: 'accepted',
      isPaid: true,
      isReleased: true,
      date: '06/07/2026',
      releasedAt: '07/07/2026 à 14:22',
      releasedAtDate: '07/07/2026',
      releasedAtTime: '14:22',
      validatedByAgentName: 'Agent Kouakou Tyson',
      agentSignatureText: 'Agent Kouakou Tyson libère affirmativement',
      inventeurCode: 'DEP-884129',
      perdantCode: 'RET-309481',
      inventeurPaidAmount: 9000,
      klataFeeAmount: 1000
    }
  ]);

  const handleUpdateDemande = (updated: Partial<Demande>) => {
    setDemandes(prev => prev.map(d => d.id === 'demande-1' ? { ...d, ...updated } : d));
    
    // Synchronize global demo values
    if (updated.depositCode) {
      setDemoCode(updated.depositCode);
    }
    if (updated.docName) {
      setDemoDocName(updated.docName);
    }
    if (updated.ownerName) {
      setDemoOwnerName(updated.ownerName);
    }
    if (updated.isReleased) {
      setCommissariatStep('cloture');
      setDemoDate(new Date().toLocaleString('fr-FR'));
    }
  };

  // Nettoyage de l'ancre des pages légales
  React.useEffect(() => {
    if (activeSection === 'legal') return;
    if (legalTabFromHash(window.location.hash)) setLegalHash(null);
  }, [activeSection]);

  /** Demandes d'accès que j'ai à traiter sur les pièces que j'ai trouvées */
  const pendingDemandesCount = myFinderDossiers(demandes, currentUser).filter(d => d.status === 'pending').length;

  /** Argent en jeu : ce qui m'attend comme inventeur, ce que je dois comme propriétaire */
  const pendingEscrowAmount = (() => {
    if (!currentUser) return 0;
    const toReceive = myFinderDossiers(demandes, currentUser)
      .filter(d => d.isPaid && !d.isReleased)
      .reduce((sum, d) => {
        const config = DOCUMENT_CONFIGS.find(
          c => d.docName.toLowerCase().includes(c.id) || c.name.toLowerCase().includes(d.docName.toLowerCase())
        );
        const pricing = getDocumentPricing(config?.id || d.docName);
        return sum + (d.inventeurPaidAmount || pricing.inventorShare);
      }, 0);
    return toReceive;
  })();

  // Search filter
  const [searchFilter, setSearchFilter] = useState('');

  const handleTriggerAuth = (mode: 'login' | 'register' = 'login') => {
    setOtpDefaultMode(mode);
    setIsOtpOpen(true);
  };

  /**
   * Construit la demande d'accès envoyée à la personne qui détient la pièce.
   * Elle reprend ce que le propriétaire a déjà déclaré sous son numéro, s'il l'a fait.
   */
  const buildAccessRequest = (foundDec: DeclarationDecouverte, user: User): Demande => {
    const docConfig = DOCUMENT_CONFIGS.find(d => d.id === foundDec.documentTypeId);
    const declaration = lossDeclarations.find(
      l => samePhone(l.ownerPhone, user.phone) && l.documentTypeId === foundDec.documentTypeId
    );

    return {
      id: `demande-${Date.now()}`,
      foundDecId: foundDec.id,
      docName: docConfig?.name || foundDec.documentTypeId,
      ownerName: declaration?.ownerName || foundDec.ownerName,
      ownerBirthDate: declaration?.ownerBirthDate,
      ownerBirthPlace: declaration?.ownerBirthPlace,
      docNumber: foundDec.documentNumber,
      lostPlace: declaration?.lostPlace || foundDec.foundPlace,
      lostDate: declaration?.lostDate || foundDec.foundDate,
      lostDescription: declaration?.description,
      foundDescription: foundDec.description,
      loserPhone: user.phone,
      inventeurPhone: foundDec.finderPhone,
      status: 'pending',
      accessGranted: false,
      date: new Date().toLocaleDateString('fr-FR'),
      isPaid: false,
      perdantCode: `RET-${Math.floor(100000 + Math.random() * 900000)}`,
      inventeurCode: `DEP-${Math.floor(100000 + Math.random() * 900000)}`,
    };
  };

  /** Depuis la recherche : « c'est ma pièce ». Sans compte, on demande d'abord l'inscription. */
  const handleDirectClaim = (foundDecId: string) => {
    const foundDec = foundDeclarations.find(fd => fd.id === foundDecId);
    if (!foundDec) return;

    if (!currentUser) {
      setPendingDirectClaimId(foundDecId);
      handleTriggerAuth('register');
      return;
    }

    const already = demandes.find(d => d.foundDecId === foundDecId && samePhone(d.loserPhone, currentUser.phone));
    if (already) {
      setActiveSection('space-matches');
      window.scrollTo({ top: 0 });
      return;
    }

    setDemandes(prev => [buildAccessRequest(foundDec, currentUser), ...prev]);
    setActiveSection('space-matches');
    window.scrollTo({ top: 0 });
  };

  const handleLoginSuccess = (user: User) => {
    setCurrentUser(user);

    // Le compte rejoint la liste des numéros déjà ouverts
    setAccounts(prev => (prev.some(a => samePhone(a.phone, user.phone)) ? prev : [...prev, user]));

    // Fusion : les déclarations laissées sous ce numéro rejoignent le compte
    const orphelines = lossDeclarations.filter(d => samePhone(d.ownerPhone, user.phone) && d.userId !== user.id);
    if (orphelines.length > 0) {
      setLossDeclarations(prev =>
        prev.map(d => (samePhone(d.ownerPhone, user.phone) ? { ...d, userId: user.id } : d))
      );
      setMergeNotice(
        orphelines.length > 1
          ? `Nous avons retrouvé vos ${orphelines.length} déclarations.`
          : 'Nous avons retrouvé votre déclaration.'
      );
    }
    setFoundDeclarations(prev =>
      prev.map(d => (samePhone(d.finderPhone, user.phone) ? { ...d, userId: user.id } : d))
    );

    // La personne venait de cliquer « c'est ma pièce » : on crée la demande d'accès
    if (pendingDirectClaimId) {
      const foundDec = foundDeclarations.find(fd => fd.id === pendingDirectClaimId);
      setPendingDirectClaimId(null);
      if (foundDec && !demandes.some(d => d.foundDecId === foundDec.id && samePhone(d.loserPhone, user.phone))) {
        setDemandes(prev => [buildAccessRequest(foundDec, user), ...prev]);
        setActiveSection('space-matches');
        return;
      }
    }

    // Après connexion depuis une page de déclaration, on y reste
    if (activeSection === 'declare-found' || activeSection === 'declare-lost') return;

    setActiveSection('space');
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setActiveSection('home');
  };

  const handleAddLossDeclaration = (newDec: Omit<DeclarationPerte, 'id' | 'userId' | 'createdAt' | 'status'>) => {
    const declaration: DeclarationPerte = {
      ...newDec,
      id: `perte-${Date.now()}`,
      userId: currentUser?.id || '',
      status: 'En recherche',
      createdAt: new Date().toISOString()
    };
    setLossDeclarations(prev => [declaration, ...prev]);
  };

  const handleAddFoundDeclaration = (newDec: Omit<DeclarationDecouverte, 'id' | 'userId' | 'createdAt' | 'status' | 'isFeePaid'>) => {
    const declaration: DeclarationDecouverte = {
      ...newDec,
      id: `trouve-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
      userId: currentUser?.id || '',
      finderPhone: newDec.finderPhone || currentUser?.phone,
      status: 'En attente',
      isFeePaid: true,
      createdAt: new Date().toISOString()
    };
    setFoundDeclarations(prev => [declaration, ...prev]);
  };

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
  ].includes(activeSection);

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
        />
      )}

      {/* Main Content Layout with soft fades */}
      <main className="flex-grow">
        {activeSection === 'home' && (
          <div className="animate-fade-in">
            <HomePage
              onTriggerAuth={handleTriggerAuth}
              setActiveSection={setActiveSection}
              lossDeclarations={lossDeclarations}
              foundDeclarations={foundDeclarations}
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
              lossDeclarations={lossDeclarations}
              foundDeclarations={foundDeclarations}
              currentUser={currentUser}
              onDirectClaim={handleDirectClaim}
            />
          </div>
        )}

        {(activeSection === 'declare-lost' || activeSection === 'declare-found') && (
          <div className="animate-fade-in" id="view-declare">
            <DeclarationForm
              mode={activeSection === 'declare-found' ? 'INVENTEUR' : 'PERDANT'}
              backLabel={currentUser ? 'Retour à mon espace' : "Retour à l'accueil"}
              onBack={() => {
                setActiveSection(currentUser ? 'space' : 'home');
                window.scrollTo({ top: 0 });
              }}
              currentUser={currentUser}
              onTriggerAuth={handleTriggerAuth}
              onAddLossDeclaration={handleAddLossDeclaration}
              onAddFoundDeclaration={handleAddFoundDeclaration}
              foundDeclarations={foundDeclarations}
            />
          </div>
        )}

        {SPACE_SECTIONS.includes(activeSection) && currentUser && (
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
                            : 'home'
              }
              onBack={() => {
                setActiveSection(activeSection === 'space-withdraw' ? 'space-wallet' : 'space');
                window.scrollTo({ top: 0 });
              }}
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
              onAddTestimonial={handleAddTestimonial}
              notice={mergeNotice}
              onDismissNotice={() => setMergeNotice('')}
            />
          </div>
        )}

        {activeSection === 'commissariat' && (
          <div className="animate-fade-in text-left" id="view-commissariat">
            {!commissariatAgent ? (
              <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-10">
                <CommissariatLogin
                  onLoginSuccess={(agent) => setCommissariatAgent(agent)}
                  onBackToHome={() => {
                    setActiveSection('home');
                    window.scrollTo({ top: 0 });
                  }}
                />
              </div>
            ) : (
              <CommissariatShell
                tab={commissariatTab}
                onTabChange={(tab) => {
                  setCommissariatTab(tab);
                  if (tab === 'workflow') setCommissariatStep('validation');
                }}
                agent={commissariatAgent}
                onLogout={() => setCommissariatAgent(null)}
                panels={<StationsRail />}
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
                    setAlerts={setUrgentAlerts}
                    mobilePanels={<StationsRail tone="light" />}
                  />
                )}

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
                    demandes={demandes}
                    station={commissariatAgent.station}
                    onGoToRegister={() => setCommissariatTab('register')}
                    onDepositSuccess={(deposit, demandeId) => {
                      const record: DepositRecord = {
                        ...deposit,
                        id: `dep-${Date.now()}`,
                        depositedAt: new Date().toISOString(),
                        agent: commissariatAgent.name,
                        status: 'en_garde',
                      };
                      setDeposits((prev) => [record, ...prev]);
                      setLastDepositId(record.id);
                      setRegisterQuery('');

                      // Le dossier ouvert par son code passe à l'étape « déposée »
                      setDemandes((prev) =>
                        prev.map((d) =>
                          d.id === demandeId
                            ? {
                                ...d,
                                isDeposited: true,
                                commissariatName: commissariatAgent.station,
                                commissariatAddress: "Boulevard Latrille, face au supermarché Sococé, Abidjan",
                                depositCode: d.inventeurCode || deposit.code,
                                retrievalCode: deposit.code,
                                perdantCode: deposit.code,
                                depositedAtDate: new Date().toLocaleDateString('fr-FR'),
                                depositedAtTime: new Date()
                                  .toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
                                  .replace('h', ':'),
                                depositedAtDay: "Aujourd'hui",
                                depositDeadlineDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toLocaleDateString('fr-FR'),
                                depositDeadlineDay: 'Sous 48h',
                              }
                            : d
                        )
                      );
                      setDemoCode(deposit.code);
                      setDemoDocName(deposit.docType);
                      setDemoOwnerName(deposit.ownerName);
                    }}
                  />
                )}

                {commissariatTab === 'workflow' && (
                  commissariatStep === 'validation' ? (
                    <AgentValidationPanel
                      prefillCode={guichetPrefill}
                      demandes={demandes}
                      setDemandes={setDemandes}
                      onRestituted={(data) => {
                        setDeposits((prev) =>
                          prev.map((d) =>
                            d.code.toUpperCase() === data.code
                              ? { ...d, status: 'restituee', retrievedAt: new Date().toISOString() }
                              : d
                          )
                        );
                        setGuichetPrefill('');
                        setDemoDocName(data.docName);
                        setDemoDate(data.dateRestitution);
                        setCommissariatStep('cloture');
                      }}
                    />
                  ) : (
                    <RestitutionConfirmation
                      docName={demoDocName}
                      dateRestitution={demoDate || new Date().toLocaleString('fr-FR')}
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
                <DepositDetail deposit={openedDeposit} onClose={() => setOpenedDeposit(null)} onHandOver={handOverDeposit} />
              )}
            </AnimatePresence>
          </div>
        )}

      </main>

      {/* Footer bar (masqué dans l'espace commissariat) */}
      {!isStandalonePage && (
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
                  ['privacy', 'Charte de protection APDP-CI', 'footer-link-privacy'],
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

          <p className="mt-12 pt-6 border-t border-white/10 text-xs text-indigo-100/50">
            © 2026 KLATA. Tous droits réservés.
          </p>
        </div>
      </footer>
      )}

      {/* OTP Authentication Modal popup */}
      <OTPAuthModal
        isOpen={isOtpOpen}
        onClose={() => setIsOtpOpen(false)}
        onLoginSuccess={handleLoginSuccess}
        accounts={accounts}
        defaultMode={otpDefaultMode}
      />

      {/* Bannière de Consentement d'accueil (CGU) */}
      {activeSection !== 'legal' && <TermsConsentBanner onOpenFullTerms={openLegalPage} />}

    </div>
  );
}
