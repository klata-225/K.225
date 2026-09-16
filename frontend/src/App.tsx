/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import HowItWorks from './components/HowItWorks';
import PricingGrid from './components/PricingGrid';
import FAQ from './components/FAQ';
import DeclarationForm from './components/DeclarationForm';
import OTPAuthModal from './components/OTPAuthModal';
import InventorDashboard from './components/InventorDashboard';
import LoserDashboard from './components/LoserDashboard';
import TrackingView from './components/TrackingView';
import DepotForm from './components/DepotForm';
import ReclamationForm from './components/ReclamationForm';
import AgentValidationPanel from './components/AgentValidationPanel';
import RestitutionConfirmation from './components/RestitutionConfirmation';
import AgentDashboard from './components/AgentDashboard';
import CommissariatLogin from './components/CommissariatLogin';
import TermsOfServiceModal from './components/TermsOfServiceModal';
import TermsConsentBanner from './components/TermsConsentBanner';
import { User, Role, DeclarationPerte, DeclarationDecouverte, Demande, Testimonial } from './types';
import { DOCUMENT_CONFIGS, getDocumentPricing, INITIAL_LOSS_DECLARATIONS, INITIAL_FOUND_DECLARATIONS, INITIAL_TESTIMONIALS } from './data';
import { ShieldCheck, ArrowRight, HeartHandshake, UserPlus, Info, PlusCircle, CheckCircle, Search, Clock, ListCollapse, Sparkles, Eye, Shield, LogOut, ArrowLeft } from 'lucide-react';

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeSection, setActiveSection] = useState<string>('home');
  const [isOtpOpen, setIsOtpOpen] = useState(false);
  const [otpDefaultRole, setOtpDefaultRole] = useState<Role>('PERDANT');
  const [pendingDirectClaimId, setPendingDirectClaimId] = useState<string | null>(null);
  const [isTermsOpen, setIsTermsOpen] = useState(false);
  const [termsInitialTab, setTermsInitialTab] = useState<'cgu' | 'privacy' | 'antifraud'>('cgu');

  // États pour la simulation du workflow Commissariat
  const [commissariatAgent, setCommissariatAgent] = useState<{ name: string; matricule: string; grade: string; station: string } | null>(null);
  const [commissariatStep, setCommissariatStep] = useState<'validation' | 'cloture'>('validation');
  const [commissariatTab, setCommissariatTab] = useState<'dashboard' | 'depot' | 'workflow'>('dashboard');
  const [demoCode, setDemoCode] = useState('7B9E3A');
  const [demoDocName, setDemoDocName] = useState("Carte Nationale d'Identité");
  const [demoOwnerName, setDemoOwnerName] = useState('Kouamé Konan Yao');
  const [demoDate, setDemoDate] = useState('');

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
      id: 'demande-1',
      foundDecId: 'decouverte-1',
      docName: 'Permis de Conduire',
      ownerName: 'Koffi Konan Jean-Pierre',
      lostPlace: 'Abidjan, Plateau (près de la BCEAO)',
      lostDate: '08/07/2026',
      loserPhone: '+225 07 45 21 11 89',
      status: 'accepted',
      isPaid: false,
      date: '10/07/2026'
    },
    {
      id: 'demande-2',
      foundDecId: 'decouverte-new',
      docName: "Carte Nationale d'Identité (CNI)",
      ownerName: 'Awa Coulibaly',
      lostPlace: 'Marché d\'Adjamé, Abidjan',
      lostDate: '09/07/2026',
      loserPhone: '+225 05 89 24 42 22',
      ownerBirthDate: '15/09/1997',
      ownerBirthPlace: 'Abidjan',
      status: 'pending',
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

  const handleLoginAs = (role: 'PERDANT' | 'INVENTEUR' | 'AGENT') => {
    if (role === 'PERDANT') {
      const demoPerdant: User = {
        id: 'user-perdant-1',
        fullName: 'Koffi Konan Jean-Pierre',
        phone: '+225 07 45 21 11 89',
        role: 'PERDANT',
        city: 'Abidjan',
        isVerified: true,
        avatarUrl: 'https://api.dicebear.com/7.x/adventurer/svg?seed=pierre'
      };
      setCurrentUser(demoPerdant);
      setActiveSection('loser-dashboard');
    } else if (role === 'INVENTEUR') {
      const demoInventeur: User = {
        id: 'user-inventeur-1',
        fullName: 'Koffi Konan Jean',
        phone: '+225 07 45 21 11 89',
        role: 'INVENTEUR',
        city: 'Abidjan',
        isVerified: true,
        avatarUrl: 'https://api.dicebear.com/7.x/adventurer/svg?seed=koffi'
      };
      setCurrentUser(demoInventeur);
      setActiveSection('dashboard');
    } else if (role === 'AGENT') {
      setCurrentUser(null);
      setActiveSection('commissariat');
      setCommissariatTab('workflow');
      setCommissariatStep('validation');
    }
  };

  const handleSwitchSection = (section: string, tab?: 'dashboard' | 'depot' | 'workflow') => {
    setActiveSection(section);
    if (section === 'commissariat' && tab) {
      setCommissariatTab(tab);
      setCommissariatStep('validation');
    }
  };

  // Redirect logged-in INVENTEUR and PERDANT away from general public pages (home, how-it-works, pricing)
  React.useEffect(() => {
    if (currentUser?.role === 'INVENTEUR' && activeSection !== 'dashboard' && activeSection !== 'escrow') {
      setActiveSection('dashboard');
    } else if (currentUser?.role === 'PERDANT' && activeSection !== 'loser-dashboard' && activeSection !== 'declare' && activeSection !== 'tracking') {
      setActiveSection('loser-dashboard');
    }
  }, [currentUser?.role, activeSection]);

  const pendingDemandesCount = currentUser?.role === 'INVENTEUR' 
    ? demandes.filter(d => d.status === 'pending').length 
    : 0;

  const pendingEscrowAmount = currentUser?.role === 'INVENTEUR'
    ? demandes
        .filter(d => d.status === 'accepted' && d.isPaid && !d.isReleased)
        .reduce((sum, d) => {
          const docConfig = DOCUMENT_CONFIGS.find(c => 
            d.docName.toLowerCase().includes(c.id) || 
            c.name.toLowerCase().includes(d.docName.toLowerCase())
          );
          const pricing = getDocumentPricing(docConfig?.id || d.docName, false);
          const inventorShare = d.inventeurPaidAmount || pricing.inventorShare;
          return sum + inventorShare;
        }, 0)
    : currentUser?.role === 'PERDANT'
    ? (() => {
        const myLossDeclarations = lossDeclarations.filter(ld => ld.userId === currentUser.id || ld.userId === 'user-perdant-1');
        const myDemandes = demandes.filter(de => 
          de.loserPhone === currentUser.phone || 
          myLossDeclarations.some(ld => ld.ownerName.toLowerCase() === de.ownerName.toLowerCase()) ||
          de.id === 'demande-1' || de.id === 'demande-2'
        );
        const hasMultipleDocs = myLossDeclarations.length > 1 || myDemandes.length > 1;

        return demandes
          .filter(d => d.status === 'accepted' && d.isPaid && !d.isReleased)
          .reduce((sum, d) => {
            const docConfig = DOCUMENT_CONFIGS.find(c => 
              d.docName.toLowerCase().includes(c.id) || 
              c.name.toLowerCase().includes(d.docName.toLowerCase())
            );
            const pricing = getDocumentPricing(docConfig?.id || d.docName, false);
            return sum + pricing.rewardAmount;
          }, 0);
      })()
    : 0;

  // Search filter
  const [searchFilter, setSearchFilter] = useState('');

  const handleTriggerAuth = (role: Role) => {
    setOtpDefaultRole(role);
    setIsOtpOpen(true);
  };

  const handleDirectClaim = (foundDecId: string) => {
    const foundDec = foundDeclarations.find(fd => fd.id === foundDecId);
    if (!foundDec) return;

    if (!currentUser) {
      setPendingDirectClaimId(foundDecId);
      handleTriggerAuth('PERDANT');
      return;
    }

    if (currentUser.role !== 'PERDANT') {
      alert("Seul un Propriétaire (Perdant) de document peut faire une correspondance directe.");
      return;
    }

    // Already logged in as PERDANT, create the matching demande
    const docConfig = DOCUMENT_CONFIGS.find(d => d.id === foundDec.documentTypeId);
    const newDemande: Demande = {
      id: `demande-direct-${Date.now()}`,
      foundDecId: foundDec.id,
      docName: docConfig?.name || foundDec.documentTypeId,
      ownerName: foundDec.ownerName,
      lostPlace: foundDec.foundPlace,
      lostDate: foundDec.foundDate,
      loserPhone: currentUser.phone,
      status: 'accepted',
      date: new Date().toLocaleDateString('fr-FR'),
      isPaid: false,
      isConfirmedByLoser: true,
      perdantCode: `RET-${Math.floor(100000 + Math.random() * 900000)}`,
      inventeurCode: `DEP-${Math.floor(100000 + Math.random() * 900000)}`,
    };

    setDemandes(prev => [newDemande, ...prev]);
    setActiveSection('loser-dashboard');
    setTimeout(() => {
      alert(`Félicitations ${currentUser.fullName} ! Correspondance directe établie sans saisie de formulaire. Votre dossier de restitution pour votre "${docConfig?.name || foundDec.documentTypeId}" est prêt. Vous pouvez maintenant procéder à la consignation de la récompense.`);
    }, 200);
  };

  const handleLoginSuccess = (user: User) => {
    setCurrentUser(user);
    
    if (user.role === 'PERDANT' && pendingDirectClaimId) {
      const foundDec = foundDeclarations.find(fd => fd.id === pendingDirectClaimId);
      if (foundDec) {
        const docConfig = DOCUMENT_CONFIGS.find(d => d.id === foundDec.documentTypeId);
        const newDemande: Demande = {
          id: `demande-direct-${Date.now()}`,
          foundDecId: foundDec.id,
          docName: docConfig?.name || foundDec.documentTypeId,
          ownerName: foundDec.ownerName,
          lostPlace: foundDec.foundPlace,
          lostDate: foundDec.foundDate,
          loserPhone: user.phone,
          status: 'accepted',
          date: new Date().toLocaleDateString('fr-FR'),
          isPaid: false,
          isConfirmedByLoser: true,
          perdantCode: `RET-${Math.floor(100000 + Math.random() * 900000)}`,
          inventeurCode: `DEP-${Math.floor(100000 + Math.random() * 900000)}`,
        };

        setDemandes(prev => [newDemande, ...prev]);
        setPendingDirectClaimId(null);
        setActiveSection('loser-dashboard');
        
        setTimeout(() => {
          alert(`Félicitations ${user.fullName} ! Correspondance directe établie sans saisie de formulaire. Votre dossier de restitution pour votre "${docConfig?.name || foundDec.documentTypeId}" est prêt. Vous pouvez maintenant procéder à la consignation de la récompense.`);
        }, 300);
        return;
      }
    }

    if (user.role === 'INVENTEUR') {
      setActiveSection('dashboard');
    } else if (user.role === 'PERDANT') {
      setActiveSection('loser-dashboard');
    } else if (activeSection === 'home') {
      setActiveSection('declare');
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setActiveSection('home');
  };

  const handleAddLossDeclaration = (newDec: Omit<DeclarationPerte, 'id' | 'userId' | 'createdAt' | 'status'>) => {
    const declaration: DeclarationPerte = {
      ...newDec,
      id: `perte-${Date.now()}`,
      userId: currentUser?.id || 'anonymous',
      status: 'En recherche',
      createdAt: new Date().toISOString()
    };
    setLossDeclarations(prev => [declaration, ...prev]);
  };

  const handleAddFoundDeclaration = (newDec: Omit<DeclarationDecouverte, 'id' | 'userId' | 'createdAt' | 'status' | 'isFeePaid'>) => {
    const declaration: DeclarationDecouverte = {
      ...newDec,
      id: `trouve-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
      userId: currentUser?.id || 'anonymous',
      status: 'En attente',
      isFeePaid: true,
      createdAt: new Date().toISOString()
    };
    setFoundDeclarations(prev => [declaration, ...prev]);
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800 flex flex-col selection:bg-indigo-100 selection:text-indigo-900" id="app-root-container">
      
      {/* Navbar component (hidden in Espace Commissariat) */}
      {activeSection !== 'commissariat' && (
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
          <div className="animate-fade-in" id="view-home">
            <Hero
              onTriggerAuth={handleTriggerAuth}
              setActiveSection={setActiveSection}
              lossDeclarations={lossDeclarations}
              foundDeclarations={foundDeclarations}
              testimonials={testimonials}
              currentUser={currentUser}
              onDirectClaim={handleDirectClaim}
            />
            
            {/* Visual highlight metrics section */}
            <section className="py-12 bg-white border-y border-slate-100">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
                  <div className="space-y-1">
                    <strong className="block text-3xl sm:text-4xl font-black text-indigo-600 font-mono">100%</strong>
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Confiance & Sécurité</span>
                  </div>
                  <div className="space-y-1">
                    <strong className="block text-3xl sm:text-4xl font-black text-indigo-600 font-mono">24h</strong>
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Délai moyen de match</span>
                  </div>
                  <div className="space-y-1">
                    <strong className="block text-3xl sm:text-4xl font-black text-indigo-600 font-mono">100 FCFA</strong>
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Frais d'Annonce Unique</span>
                  </div>
                  <div className="space-y-1">
                    <strong className="block text-3xl sm:text-4xl font-black text-indigo-600 font-mono">Wave/OM</strong>
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Opérateurs intégrés</span>
                  </div>
                </div>
              </div>
            </section>

            <HowItWorks />
            <PricingGrid />
            <FAQ />
          </div>
        )}

        {activeSection === 'how-it-works' && (
          <div className="animate-fade-in" id="view-how-it-works">
            <HowItWorks />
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

        {activeSection === 'declare' && (
          <div className="animate-fade-in" id="view-declare">
            <DeclarationForm
              currentUser={currentUser}
              onTriggerAuth={handleTriggerAuth}
              onAddLossDeclaration={handleAddLossDeclaration}
              onAddFoundDeclaration={handleAddFoundDeclaration}
            />
          </div>
        )}

        {(activeSection === 'dashboard' || activeSection === 'escrow') && currentUser && currentUser.role === 'INVENTEUR' && (
          <div className="animate-fade-in" id="view-dashboard">
            <InventorDashboard
              currentUser={currentUser}
              foundDeclarations={foundDeclarations}
              lossDeclarations={lossDeclarations}
              onAddFoundDeclaration={handleAddFoundDeclaration}
              setActiveSection={setActiveSection}
              activeSubTab={activeSection}
              demandes={demandes}
              setDemandes={setDemandes}
              onAddTestimonial={handleAddTestimonial}
            />
          </div>
        )}

        {activeSection === 'loser-dashboard' && currentUser && currentUser.role === 'PERDANT' && (
          <div className="animate-fade-in" id="view-loser-dashboard">
            <LoserDashboard
              currentUser={currentUser}
              lossDeclarations={lossDeclarations}
              demandes={demandes}
              setDemandes={setDemandes}
              setActiveSection={setActiveSection}
              onAddTestimonial={handleAddTestimonial}
            />
          </div>
        )}

        {activeSection === 'commissariat' && (
          <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6 sm:space-y-8 animate-fade-in text-left" id="view-commissariat">
            {!commissariatAgent ? (
              <CommissariatLogin 
                onLoginSuccess={(agent) => setCommissariatAgent(agent)} 
              />
            ) : (
              <>
                {/* Bannière d'en-tête */}
                <div className="bg-slate-950 rounded-2xl sm:rounded-3xl p-5 sm:p-8 text-white relative overflow-hidden border border-slate-800 shadow-xl">
                  <div className="absolute right-0 top-0 translate-x-10 -translate-y-10 w-96 h-96 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />
                  <div className="absolute left-0 bottom-0 -translate-x-10 translate-y-10 w-96 h-96 bg-emerald-500/5 rounded-full blur-3xl pointer-events-none" />
                  
                  <div className="relative space-y-4">
                    <span className="px-3 py-1 bg-indigo-500/15 text-indigo-400 border border-indigo-500/20 text-[10px] font-mono font-bold tracking-widest uppercase rounded-full inline-block">
                      Module Ministériel & Sécurisé
                    </span>

                    <div className="space-y-1">
                      <h2 className="text-xl sm:text-3xl font-black tracking-tight text-white leading-tight">
                        Espace d'Échange & Commissariats CI
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-400 font-medium max-w-2xl leading-relaxed">
                        Interface professionnelle de dépôt, de rapprochement et de restitution sécurisée de pièces d'identité administratives consignées en Côte d'Ivoire.
                      </p>
                    </div>

                    {/* Active agent session block */}
                    <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-slate-800/80">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 shrink-0">
                          <Shield className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <span className="text-[9px] uppercase font-bold text-[#FF8C00] block tracking-wider truncate">Session Active • {commissariatAgent.station}</span>
                          <strong className="text-xs sm:text-sm font-black text-white block truncate">{commissariatAgent.grade} {commissariatAgent.name}</strong>
                          <span className="text-[11px] sm:text-xs text-slate-400 font-mono">(N° Matr. {commissariatAgent.matricule})</span>
                        </div>
                      </div>
                      <button
                        onClick={() => setCommissariatAgent(null)}
                        className="px-4 py-2.5 bg-slate-900 border border-slate-800 hover:border-rose-500/30 hover:bg-rose-500/5 hover:text-rose-400 text-xs text-slate-300 font-extrabold uppercase tracking-wider rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0 w-full sm:w-auto"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Se Déconnecter</span>
                      </button>
                    </div>
                  </div>
                </div>

            {/* Onglets de Navigation de l'Espace Commissariat */}
            <div className="overflow-x-auto no-scrollbar border-b border-slate-200">
              <div className="flex flex-nowrap min-w-full gap-1 sm:gap-2 pb-0.5">
                <button
                  onClick={() => setCommissariatTab('dashboard')}
                  className={`py-2.5 sm:py-3 px-4 sm:px-6 text-xs sm:text-sm font-black uppercase tracking-wider border-b-2 transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                    commissariatTab === 'dashboard'
                      ? 'border-indigo-600 text-indigo-600'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Tableau de bord Agent
                </button>
                <button
                  onClick={() => setCommissariatTab('depot')}
                  className={`py-2.5 sm:py-3 px-4 sm:px-6 text-xs sm:text-sm font-black uppercase tracking-wider border-b-2 transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                    commissariatTab === 'depot'
                      ? 'border-indigo-600 text-indigo-600'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Enregistrer un Dépôt Physique
                </button>
                <button
                  onClick={() => setCommissariatTab('workflow')}
                  className={`py-2.5 sm:py-3 px-4 sm:px-6 text-xs sm:text-sm font-black uppercase tracking-wider border-b-2 transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                    commissariatTab === 'workflow'
                      ? 'border-indigo-600 text-indigo-600'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Guichet de Restitution
                </button>
              </div>
            </div>

            {/* Contenu selon l'onglet actif */}
            {commissariatTab === 'dashboard' && (
              <div className="animate-fade-in">
                <AgentDashboard />
              </div>
            )}

            {commissariatTab === 'depot' && (
              <div className="animate-fade-in space-y-6">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-3xl text-xs text-slate-600 space-y-1">
                  <span className="font-extrabold uppercase text-[10px] text-indigo-600 block">Enregistrement au Commissariat</span>
                  <p className="font-medium">
                    Lorsqu'un inventeur ou citoyen dépose une pièce d'identité physique trouvée, l'agent de service utilise ce formulaire pour enregistrer les détails officiels de la pièce administrative. La validation génère un code numérique cryptographique unique que l'inventeur pourra renseigner ou transmettre pour confirmer la garde légitime de l'objet.
                  </p>
                </div>
                <DepotForm 
                  onDepositSuccess={(data) => {
                    handleUpdateDemande({
                      isDeposited: true,
                      commissariatName: "12ème Arrondissement - Cocody (Deux Plateaux)",
                      commissariatAddress: "Boulevard Latrille, face au supermarché Sococé, Abidjan",
                      depositCode: data.codeDepot,
                      retrievalCode: data.codeDepot,
                      inventeurCode: data.codeDepot,
                      perdantCode: data.codeDepot,
                      depositedAtDate: new Date().toLocaleDateString('fr-FR'),
                      depositedAtTime: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace('h', ':'),
                      depositedAtDay: "Aujourd'hui",
                      depositDeadlineDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toLocaleDateString('fr-FR'),
                      depositDeadlineDay: 'Sous 48h'
                    });
                    setDemoCode(data.codeDepot);
                    setDemoDocName(data.docName);
                    setDemoOwnerName(data.ownerName || 'Kouamé Konan Yao');
                  }} 
                />
              </div>
            )}

            {commissariatTab === 'workflow' && (
              <div className="space-y-6 animate-fade-in">
                {/* Rappel du code de démo généré pour faciliter le test à l'utilisateur */}
                <div className="p-4 bg-slate-900 border border-slate-800 text-white rounded-3xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs shadow-md">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-indigo-400 font-extrabold uppercase tracking-wider text-[10px]">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span>Mode Démo & Test d'Échange</span>
                    </div>
                    <p className="text-xs text-slate-300 font-medium max-w-xl">
                      Lorsqu'un perdant se présente au guichet du commissariat, il fournit son code numérique reçu. L'agent n'a qu'à saisir ce code pour charger les informations de la pièce et générer le QR code d'échange de décharge physique.
                    </p>
                  </div>
                  <div className="flex flex-col items-start md:items-end bg-slate-950 p-3 rounded-xl border border-slate-800 shrink-0">
                    <span className="text-[9px] uppercase tracking-wider text-slate-500 font-bold block mb-1">Dernier code généré :</span>
                    <strong className="font-mono text-emerald-400 font-black text-sm select-all">
                      {demoCode}
                    </strong>
                    <span className="text-[9px] text-indigo-400 font-semibold block mt-0.5">
                      {demoDocName} ({demoOwnerName})
                    </span>
                  </div>
                </div>

                {/* Rendu dynamique du Guichet de Validation selon le step courant */}
                <div className="py-2">
                  {commissariatStep === 'validation' ? (
                    <div className="animate-fade-in">
                      <AgentValidationPanel 
                        demandes={demandes}
                        setDemandes={setDemandes}
                        onRestituted={(data) => {
                          setDemoDocName(data.docName);
                          setDemoDate(data.dateRestitution);
                          setCommissariatStep('cloture');
                        }}
                      />
                    </div>
                  ) : (
                    <div className="animate-fade-in">
                      <RestitutionConfirmation 
                        docName={demoDocName}
                        dateRestitution={demoDate || new Date().toLocaleString('fr-FR')}
                        onClose={() => {
                          setCommissariatStep('validation');
                        }}
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
          </div>
        )}


      </main>

      {/* Footer bar */}
      <footer className="bg-slate-900 text-slate-400 py-12 border-t border-slate-800" id="main-footer">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="flex items-center justify-center w-8 h-8 bg-indigo-600 rounded-lg text-white">
                  <span className="text-xs font-black tracking-tight select-none">KL</span>
                </div>
                <span className="text-lg font-black text-white tracking-tight">KLATA<span className="text-[#E05C1A]">.</span></span>
              </div>
              <p className="text-xs leading-relaxed text-slate-400">
                La plateforme citoyenne et tiers de confiance de référence pour la restitution sécurisée de pièces d'identité et documents égarés.
              </p>
            </div>
            
            <div>
              <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-4">Légal & Sécurité</h4>
              <ul className="space-y-2 text-xs">
                <li>
                  <button 
                    onClick={() => {
                      setTermsInitialTab('privacy');
                      setIsTermsOpen(true);
                    }}
                    className="hover:text-white transition-colors cursor-pointer text-left"
                    id="footer-link-privacy"
                  >
                    Charte Protection APDP-CI
                  </button>
                </li>
                <li>
                  <button 
                    onClick={() => {
                      setTermsInitialTab('cgu');
                      setIsTermsOpen(true);
                    }}
                    className="hover:text-white transition-colors cursor-pointer text-left"
                    id="footer-link-cgu"
                  >
                    Conditions Générales (CGU)
                  </button>
                </li>
                <li>
                  <button 
                    onClick={() => {
                      setTermsInitialTab('antifraud');
                      setIsTermsOpen(true);
                    }}
                    className="hover:text-white transition-colors cursor-pointer text-left"
                    id="footer-link-antifraud"
                  >
                    Politique Anti-Fraude (Art. 385)
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-4">Projet KLATA</h4>
              <p className="text-xs text-slate-500 mb-4">
                Développé avec soin pour garantir l'intérêt citoyen, la civilité et la protection des données de nos utilisateurs.
              </p>
              <div className="border-t border-slate-800/60 pt-3">
                <span className="text-[10px] font-black uppercase tracking-wider text-indigo-400 block mb-1">Administration</span>
                <button
                  onClick={() => {
                    setActiveSection('commissariat');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="text-xs text-slate-300 hover:text-indigo-300 font-bold transition-all cursor-pointer"
                >
                  Espace Commissariat
                </button>
              </div>
              <p className="text-[10px] text-slate-600 mt-4">
                © 2026 KLATA Inc. Tous droits réservés.
              </p>
            </div>
          </div>
        </div>
      </footer>

      {/* OTP Authentication Modal popup */}
      <OTPAuthModal
        isOpen={isOtpOpen}
        onClose={() => setIsOtpOpen(false)}
        onLoginSuccess={handleLoginSuccess}
        defaultRole={otpDefaultRole}
      />

      {/* Conditions Générales d'Utilisation (CGU) & Légal Modal */}
      <TermsOfServiceModal
        isOpen={isTermsOpen}
        onClose={() => setIsTermsOpen(false)}
        initialTab={termsInitialTab}
      />

      {/* Bannière de Consentement d'accueil (CGU) */}
      <TermsConsentBanner
        onOpenFullTerms={(tab) => {
          if (tab) setTermsInitialTab(tab);
          setIsTermsOpen(true);
        }}
      />

    </div>
  );
}
