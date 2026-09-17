import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Demande, DeclarationPerte, User, Testimonial } from '../types';
import { DOCUMENT_CONFIGS, getDocumentPricing } from '../data';
import TransactionHistory from './TransactionHistory';
import { 
  ShieldCheck, 
  Clock, 
  MapPin, 
  Building2, 
  Calendar, 
  CheckCircle2, 
  AlertCircle, 
  Lock, 
  UserCheck, 
  HelpCircle,
  Copy,
  ArrowRight,
  Sparkles,
  Coins,
  CreditCard,
  Check,
  Search,
  X,
  QrCode,
  RotateCcw,
  Ban,
  Star
} from 'lucide-react';
import TestimonialForm from './TestimonialForm';

interface LoserDashboardProps {
  currentUser: User;
  lossDeclarations: DeclarationPerte[];
  demandes: Demande[];
  setDemandes: React.Dispatch<React.SetStateAction<Demande[]>>;
  setActiveSection: (section: string) => void;
  onAddTestimonial: (testimonial: Omit<Testimonial, 'id' | 'date'>) => void;
}

export default function LoserDashboard({
  currentUser,
  lossDeclarations,
  demandes,
  setDemandes,
  setActiveSection,
  onAddTestimonial
}: LoserDashboardProps) {
  // Local payment simulation states
  const [selectedOperator, setSelectedOperator] = React.useState<string>('wave');
  const [paymentPhone, setPaymentPhone] = React.useState<string>(currentUser.phone || '');
  const [isPayingId, setIsPayingId] = React.useState<string | null>(null);

  // New States for simplified payment modal
  const [payingDemande, setPayingDemande] = React.useState<Demande | null>(null);
  const [paymentTotalReward, setPaymentTotalReward] = React.useState<number>(0);
  const [paymentStep, setPaymentStep] = React.useState<'input' | 'processing' | 'success'>('input');
  const [simulationStatus, setSimulationStatus] = React.useState<string>('');
  const [activeQrModal, setActiveQrModal] = React.useState<{ dossierId: string, code: string, title: string, subtitle: string } | null>(null);

  // Filter loss declarations belonging to this user or demo user
  const myLossDeclarations = lossDeclarations.filter(ld => ld.userId === currentUser.id || ld.userId === 'user-perdant-1');

  // Filter demands matching this user's details or preloaded demo demands for high interactivity
  const myDemandes = demandes.filter(d => 
    d.loserPhone === currentUser.phone || 
    myLossDeclarations.some(ld => ld.ownerName.toLowerCase() === d.ownerName.toLowerCase()) ||
    d.id === 'demande-1' || d.id === 'demande-2'
  );

  const hasMultipleDocs = myLossDeclarations.length > 1 || myDemandes.length > 1;

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    alert('Code copié dans le presse-papiers');
  };

  const handleOpenPayment = (demande: Demande, amount: number) => {
    setPayingDemande(demande);
    setPaymentTotalReward(amount);
    setPaymentStep('input');
    setSimulationStatus('');
  };

  const handleConfirmEscrowPayment = async () => {
    if (!payingDemande) return;
    setPaymentStep('processing');
    
    setSimulationStatus('Initiation de la transaction de séquestre Mobile Money...');
    await new Promise(r => setTimeout(r, 600));
    
    setSimulationStatus('Attente de votre confirmation par saisie de code secret sur votre téléphone...');
    await new Promise(r => setTimeout(r, 1000));
    
    setSimulationStatus('Validation reçue. Consignation sécurisée en cours chez KLATA...');
    await new Promise(r => setTimeout(r, 800));
    
    setDemandes((prev: Demande[]) =>
      prev.map(d => d.id === payingDemande.id ? { ...d, isPaid: true } : d)
    );
    
    setPaymentStep('success');
  };

  const handlePayReward = (demandeId: string) => {
    setIsPayingId(demandeId);
    setTimeout(() => {
      setDemandes((prev: Demande[]) =>
        prev.map(d => d.id === demandeId ? { ...d, isPaid: true } : d)
      );
      setIsPayingId(null);
    }, 1500);
  };

  const handleConfirmOwnership = (demandeId: string, confirmed: boolean) => {
    setDemandes((prev: Demande[]) =>
      prev.map(d => d.id === demandeId ? { ...d, isConfirmedByLoser: confirmed } : d)
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10" id="loser-dashboard-container">
      {/* Dashboard Welcome Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6 bg-gradient-to-r from-rose-500/10 via-indigo-500/5 to-transparent p-6 rounded-3xl border border-rose-100">
        <div className="space-y-2 text-left">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-rose-100 text-rose-800 text-[10px] font-black uppercase tracking-widest rounded-full">
            <Sparkles className="w-3 h-3 text-rose-600" />
            Espace Suivi Citoyen
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Bonjour, <span className="text-rose-600">{currentUser.fullName}</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 font-medium">
            Suivez en temps réel la localisation de vos documents perdus et les dépôts en commissariat sécurisé.
          </p>
        </div>

        <div className="flex gap-3">
          <button
            onClick={() => setActiveSection('declare-lost')}
            className="px-5 py-3 bg-rose-500 hover:bg-rose-600 active:scale-95 text-white font-bold text-xs rounded-2xl shadow-lg shadow-rose-100 transition-all cursor-pointer"
          >
            Déclarer une nouvelle perte
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Active Restitutions in progress (Demandes) */}
        <div className="lg:col-span-7 space-y-6">
          <h3 className="text-lg font-black text-slate-800 flex items-center gap-2 text-left">
            <Building2 className="w-5 h-5 text-rose-500" /> Restitutions en cours (Séquestre)
          </h3>

          {myDemandes.length === 0 ? (
            <div className="bg-white p-12 text-center rounded-3xl border border-slate-100 shadow-sm space-y-4">
              <div className="w-16 h-16 bg-slate-50 text-slate-400 rounded-full flex items-center justify-center mx-auto">
                <Clock className="w-8 h-8" />
              </div>
              <p className="text-slate-500 text-sm font-medium">Aucun match ou demande de restitution active pour le moment.</p>
              <p className="text-xs text-slate-400">Dès qu'un inventeur retrouve votre pièce et l'accepte, le suivi s'affichera ici.</p>
            </div>
          ) : (
            <div className="space-y-6">
              {myDemandes.map((demande) => {
                const docConfig = DOCUMENT_CONFIGS.find(c => 
                  demande.docName.toLowerCase().includes(c.id) || 
                  c.name.toLowerCase().includes(demande.docName.toLowerCase()) ||
                  (demande.docName.toLowerCase().includes('cni') && c.id === 'cni') ||
                  (demande.docName.toLowerCase().includes('permis') && c.id === 'license') ||
                  (demande.docName.toLowerCase().includes('passeport') && c.id === 'passport') ||
                  (demande.docName.toLowerCase().includes('carte bancaire') && c.id === 'bank-card')
                );
                const pricing = getDocumentPricing(docConfig?.id || demande.docName, false);
                const totalReward = pricing.rewardAmount;

                return (
                  <div key={demande.id} className="bg-white rounded-3xl border border-slate-100 shadow-lg overflow-hidden text-left hover:border-slate-200 transition-all">
                    
                    {/* Header bar of demand */}
                    <div className="bg-gradient-to-r from-slate-50 to-white p-4.5 border-b border-slate-100 flex flex-col sm:flex-row justify-between sm:items-center gap-3">
                      <div className="space-y-1">
                        <strong className="text-slate-800 text-sm block font-black">
                          {demande.docName}
                        </strong>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="text-[11px] text-slate-400 font-semibold block">
                            Titulaire inscrit : <span className="text-slate-600 font-bold">{demande.ownerName}</span>
                          </span>
                          <span className="bg-indigo-50 text-indigo-700 border border-indigo-150 text-[10px] font-black px-2 py-0.5 rounded-md font-mono flex items-center gap-1">
                            ID DOSSIER : {demande.id.toUpperCase().replace('DEMANDE-', 'KLT-')}
                          </span>
                        </div>
                      </div>
                      
                      <div>
                        {demande.status === 'pending' && (
                          <span className="bg-amber-100 text-amber-800 text-[10px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider flex items-center gap-1">
                            <Clock className="w-3 h-3 text-amber-600" />
                            En attente de validation par l'inventeur
                          </span>
                        )}
                        {demande.status === 'declined' && (
                          <span className="bg-slate-100 text-slate-600 text-[10px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider">
                            Demande refusée
                          </span>
                        )}
                        {demande.status === 'accepted' && (
                          <span className={`text-[10px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider flex items-center gap-1 ${
                            demande.isPaid 
                              ? 'bg-emerald-100 text-emerald-800' 
                              : 'bg-rose-100 text-rose-800'
                          }`}>
                            <Lock className="w-3 h-3" />
                            {demande.isPaid ? 'Séquestre Actif' : 'Paiement requis'}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Content */}
                    <div className="p-6 space-y-6">
                      {demande.status === 'pending' && (
                        <div className="p-4 bg-slate-50 border border-slate-100 rounded-2xl space-y-2 text-xs text-slate-500">
                          <p className="font-semibold text-slate-700">Votre demande est en cours d'examen par l'inventeur.</p>
                          <p>
                            L'inventeur va comparer les informations fournies pour garantir que vous êtes le propriétaire légitime. Une fois accepté, vous pourrez consigner la récompense de sécurité sous séquestre pour bloquer les fonds.
                          </p>
                        </div>
                      )}

                      {demande.status === 'accepted' && (
                        <div className="space-y-6">
                          {/* Document Visual Verification Section */}
                          <div className="space-y-4 bg-slate-50/50 p-4 rounded-2xl border border-slate-100">
                            <span className="text-[10px] font-extrabold uppercase tracking-widest text-indigo-600 block">
                              Photos & Informations du Document Trouvé (Accès Autorisé)
                            </span>
                            
                            {/* Two elegant cards representing Recto & Verso of the ID */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              {/* RECTO CARD */}
                              <div className="relative bg-gradient-to-br from-slate-100 to-slate-200 border border-slate-300 rounded-2xl p-4 overflow-hidden aspect-[1.58/1] shadow-inner flex flex-col justify-between">
                                {/* Subtle security guilloche pattern simulation */}
                                <div className="absolute inset-0 bg-[radial-gradient(#94a3b8_1px,transparent_1px)] [background-size:16px_16px] opacity-20 pointer-events-none"></div>
                                
                                <div className="flex justify-between items-start relative z-10">
                                  <div className="space-y-1">
                                    <span className="text-[8px] font-black uppercase text-slate-500 tracking-wider block">RÉPUBLIQUE DE CÔTE D'IVOIRE</span>
                                    <strong className="text-[10px] font-black text-slate-800 tracking-tight uppercase block">{demande.docName}</strong>
                                  </div>
                                  <div className="w-5 h-5 rounded-full bg-slate-300/50 flex items-center justify-center">
                                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                                  </div>
                                </div>

                                <div className="flex gap-3 items-center relative z-10 my-1">
                                  {/* Simulated ID Photo with blur over face */}
                                  <div className="w-12 h-14 bg-slate-300 rounded-lg overflow-hidden border border-slate-400 flex items-center justify-center relative shrink-0">
                                    <div className="w-8 h-10 bg-slate-400 rounded-full mt-3"></div>
                                    <div className="absolute inset-0 bg-slate-200/40 backdrop-blur-[2px] flex items-center justify-center">
                                      <span className="text-[7px] font-extrabold text-slate-700 bg-white/90 px-1 py-0.5 rounded shadow-sm text-center uppercase leading-tight scale-90">SÉCURISÉ</span>
                                    </div>
                                  </div>
                                  
                                  {/* Info details */}
                                  <div className="text-[10px] font-bold text-slate-700 space-y-0.5">
                                    <div className="text-[8px] text-slate-400 font-medium">NOM DE FAMILLE</div>
                                    <div className="uppercase font-black text-slate-900 tracking-wide text-xs">{demande.ownerName.split(' ')[0]}</div>
                                    <div className="text-[8px] text-slate-400 font-medium">PRÉNOMS</div>
                                    <div className="uppercase font-black text-slate-800">{demande.ownerName.split(' ').slice(1).join(' ') || 'Jean-Pierre'}</div>
                                  </div>
                                </div>

                                <div className="flex justify-between items-end relative z-10 text-[8px] text-slate-500 font-bold border-t border-slate-300/60 pt-1.5 mt-1">
                                  <span>NUMÉRO : **********</span>
                                  <span className="bg-slate-300 px-1.5 py-0.5 rounded text-[7px] text-slate-700 uppercase font-extrabold tracking-wider">RECTO</span>
                                </div>
                              </div>

                              {/* VERSO CARD */}
                              <div className="relative bg-gradient-to-br from-slate-100 to-slate-200 border border-slate-300 rounded-2xl p-4 overflow-hidden aspect-[1.58/1] shadow-inner flex flex-col justify-between">
                                <div className="absolute inset-0 bg-[radial-gradient(#94a3b8_1px,transparent_1px)] [background-size:16px_16px] opacity-20 pointer-events-none"></div>

                                <div className="space-y-1.5 relative z-10 text-[9px] font-bold text-slate-600">
                                  <div className="flex justify-between">
                                    <span>Date de naissance : **/**/****</span>
                                    <span>Lieu d'émission : {demande.lostPlace.split(',')[0]}</span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span>Sexe : *</span>
                                    <span>Date d'expiration : **/**/****</span>
                                  </div>
                                </div>

                                {/* Simulated MRZ bar-code area at the bottom */}
                                <div className="bg-slate-300/60 p-1.5 rounded-lg border border-slate-300/80 font-mono text-[7px] tracking-widest text-slate-700 leading-none space-y-0.5 mt-2 relative z-10 select-none">
                                  <div>{"IDCIKOFFI<<KONAN<<<<<<<<<<<<<<<<<<"}</div>
                                  <div>{"001293848<<9820304M<<<<<<<<<<<<<<<"}</div>
                                </div>

                                <div className="flex justify-between items-end relative z-10 text-[8px] text-slate-500 font-bold border-t border-slate-300/60 pt-1.5 mt-1">
                                  <span>SIGNATURE: [PROTÉGÉ]</span>
                                  <span className="bg-slate-300 px-1.5 py-0.5 rounded text-[7px] text-slate-700 uppercase font-extrabold tracking-wider">VERSO</span>
                                </div>
                              </div>
                            </div>

                            {/* Additional verified document details list */}
                            <div className="p-4 bg-white border border-slate-100 rounded-2xl text-xs space-y-2.5">
                              <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block">Informations certifiées du document trouvé</span>
                              <div className="grid grid-cols-2 gap-4">
                                <div>
                                  <span className="text-[10px] text-slate-400 font-medium block">Nom sur le document :</span>
                                  <strong className="text-slate-800 font-extrabold">{demande.ownerName}</strong>
                                </div>
                                <div>
                                  <span className="text-[10px] text-slate-400 font-medium block">Type de pièce :</span>
                                  <strong className="text-slate-800 font-extrabold">{demande.docName}</strong>
                                </div>
                                <div>
                                  <span className="text-[10px] text-slate-400 font-medium block">Lieu de découverte :</span>
                                  <strong className="text-slate-800 font-extrabold">{demande.lostPlace}</strong>
                                </div>
                                <div>
                                  <span className="text-[10px] text-slate-400 font-medium block">Statut de vérification :</span>
                                  <strong className="text-emerald-600 font-extrabold flex items-center gap-1">
                                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 animate-pulse" />
                                    Accès déverrouillé
                                  </strong>
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* ACTIONABLE OWNER CONFIRMATION OR COMPLETED ESCROW STEPS */}
                          {demande.isConfirmedByLoser === undefined ? (
                            <div className="p-5 border-2 border-dashed border-indigo-200 bg-indigo-50/30 rounded-2xl space-y-4">
                              <div className="flex items-center gap-2">
                                <HelpCircle className="w-5 h-5 text-indigo-600" />
                                <strong className="text-xs font-black text-indigo-950 uppercase">Étape 1 : S'agit-il bien de votre document ?</strong>
                              </div>
                              <p className="text-xs text-slate-600 leading-relaxed font-medium">
                                Veuillez examiner attentivement les photos de la pièce d'identité trouvée ci-dessus. Si vous reconnaissez votre pièce d'identité avec certitude, veuillez le confirmer pour passer à la consignation sécurisée.
                              </p>
                              <div className="flex gap-3">
                                <button
                                  type="button"
                                  onClick={() => handleConfirmOwnership(demande.id, false)}
                                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-all cursor-pointer"
                                >
                                  Non, ce n'est pas le mien
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleConfirmOwnership(demande.id, true)}
                                  className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white text-xs font-black rounded-xl transition-all shadow-md shadow-indigo-950/10 cursor-pointer"
                                >
                                  Oui, c'est bien mon document !
                                </button>
                              </div>
                            </div>
                          ) : demande.isConfirmedByLoser === false ? (
                            <div className="p-4 bg-rose-50 border border-rose-100 rounded-2xl space-y-1 text-xs text-rose-800">
                              <p className="font-bold">Vous avez indiqué que ce n'est pas votre document.</p>
                              <p className="text-[11px] leading-relaxed text-rose-700">
                                Le moteur KLATA continue ses recherches actives pour identifier le bon propriétaire.
                              </p>
                            </div>
                          ) : (
                            <div className="space-y-6">
                              {demande.isCancelled && (
                                <div className="p-5 border border-rose-200 bg-rose-50/70 rounded-2xl space-y-4">
                                  <div className="flex items-center gap-2.5">
                                    <div className="w-9 h-9 bg-rose-100 text-rose-800 rounded-full flex items-center justify-center shrink-0">
                                      <RotateCcw className="w-5 h-5 text-rose-600" />
                                    </div>
                                    <div className="text-left">
                                      <strong className="text-xs font-black text-rose-950 uppercase block">Dossier Annulé par la Police</strong>
                                      <span className="text-[10px] text-rose-600 font-bold block mt-0.5">La récompense a été intégralement restituée</span>
                                    </div>
                                  </div>
                                  
                                  <p className="text-xs text-slate-600 leading-relaxed font-medium text-left">
                                    Suite à une erreur de saisie, un bug ou un incident de validation au commissariat partenaire, ce dossier d'échange a été annulé par l'officier de garde.
                                  </p>

                                  <div className="p-3 bg-white border border-rose-100 rounded-xl space-y-1.5 text-xs text-left">
                                    <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400 block">Détails de la Restitution :</span>
                                    <div className="flex justify-between items-center text-slate-800 font-semibold">
                                      <span>Montant remboursé :</span>
                                      <strong className="text-rose-600 font-mono font-black">{totalReward.toLocaleString('fr-FR')} FCFA</strong>
                                    </div>
                                    <div className="flex justify-between items-center text-slate-500 text-[11px]">
                                      <span>Canal de remboursement :</span>
                                      <span className="font-bold text-slate-700">Mobile Money d'origine</span>
                                    </div>
                                    <div className="flex justify-between items-center text-slate-500 text-[11px]">
                                      <span>Statut :</span>
                                      <span className="text-emerald-600 font-bold flex items-center gap-1">
                                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
                                        Crédité / Reconstitué
                                      </span>
                                    </div>
                                  </div>

                                  <span className="text-[10px] text-slate-400 block font-semibold leading-relaxed text-left">
                                    Le montant de consignation a été automatiquement reversé sur votre compte. Si l'incident est résolu ou s'il s'agissait d'une erreur, vous pourrez relancer le processus avec l'inventeur.
                                  </span>
                                </div>
                              )}

                              {!demande.isCancelled && (
                                <>
                                  {/* Step progress checklist */}
                                  <div className="p-3 bg-emerald-50 border border-emerald-100 text-emerald-800 rounded-xl flex items-center gap-2 text-xs font-bold">
                                    <Check className="w-4 h-4 text-emerald-600 stroke-[3]" />
                                    Propriété confirmée par vous-même !
                                  </div>

                              {/* Flow of delivery status */}
                              <div className="grid grid-cols-3 gap-2 text-center text-[10px] font-bold">
                                <div className="p-2 rounded-lg border bg-emerald-50 border-emerald-100 text-emerald-700 flex items-center justify-center gap-1">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                  1. Match Validé
                                </div>
                                <div className={`p-2 rounded-lg border flex items-center justify-center gap-1 ${
                                  demande.isDeposited 
                                    ? 'bg-emerald-50 border-emerald-100 text-emerald-700' 
                                    : 'bg-amber-50 border-amber-200 text-amber-700'
                                }`}>
                                  <Building2 className={`w-3.5 h-3.5 ${demande.isDeposited ? 'text-emerald-600' : 'text-amber-500'}`} />
                                  2. Pièce déposée
                                </div>
                                <div className={`p-2 rounded-lg border flex items-center justify-center gap-1 ${
                                  demande.isReleased 
                                    ? 'bg-emerald-50 border-emerald-100 text-emerald-700' 
                                    : demande.isCommissariatValidated
                                    ? 'bg-indigo-50 border-indigo-200 text-indigo-700 animate-pulse'
                                    : 'bg-slate-50 border-slate-100 text-slate-400'
                                }`}>
                                  <Coins className="w-3.5 h-3.5" />
                                  {demande.isReleased ? '3. Clôturé & Restitué' : demande.isCommissariatValidated ? '3. En attente décharge' : '3. Récupérée'}
                                </div>
                              </div>

                              {/* CHECKPOINT: Check if loser paid reward to secure in escrow */}
                              {!demande.isPaid ? (
                                <div className="p-5 border border-rose-100 bg-rose-50/40 rounded-2xl space-y-4">
                                  <div className="flex items-center gap-2">
                                    <Lock className="w-5 h-5 text-rose-500" />
                                    <strong className="text-xs font-black text-rose-950 uppercase">Consignation de la Récompense requise</strong>
                                  </div>
                                  <p className="text-xs text-slate-600 leading-relaxed">
                                    Pour continuer, vous devez consigner le montant de la récompense (<strong>{totalReward.toLocaleString('fr-FR')} FCFA</strong>) sur le compte de séquestre sécurisé KLATA. L'argent reste bloqué de manière neutre et ne sera transféré à l'inventeur qu'après vérification physique et confirmation de l'officier de police.
                                  </p>

                                  <button
                                    onClick={() => handleOpenPayment(demande, totalReward)}
                                    className="w-full py-3 bg-rose-600 hover:bg-rose-700 active:scale-95 text-white text-xs font-black rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer shadow-md shadow-rose-950/20"
                                  >
                                    <ShieldCheck className="w-4 h-4" />
                                    Procéder à la consignation sécurisée ({totalReward.toLocaleString('fr-FR')} FCFA)
                                  </button>
                                </div>
                              ) : (
                                /* Critical Section: Deposit Location and the 2 Days retrieval Deadline if PAID */
                                demande.commissariatAddress ? (
                                  <div className="space-y-4">
                                    
                                    {/* Station address Details */}
                                    <div className="p-4 bg-slate-50 border border-slate-100 rounded-2xl space-y-2">
                                      <span className="text-[9px] font-extrabold uppercase tracking-widest text-slate-400 block">Lieu de dépôt et récupération :</span>
                                      <strong className="text-slate-800 text-sm block flex items-center gap-2">
                                        <Building2 className="w-4 h-4 text-indigo-600" />
                                        {demande.commissariatAddress.split('(')[0].trim()}
                                      </strong>
                                      <span className="text-slate-500 text-xs block flex items-center gap-1.5 font-medium">
                                        <MapPin className="w-4 h-4 text-slate-400" />
                                        {demande.commissariatAddress.includes('(') ? demande.commissariatAddress.split('(')[1].replace(')', '') : ''}
                                      </span>
                                    </div>

                                    {/* Deposition Day, Date, Hour & 2-day recovery deadline */}
                                    {demande.isReleased ? (
                                      <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl space-y-4 text-left">
                                        <div className="flex items-center gap-2.5">
                                          <div className="p-1.5 bg-emerald-100 text-emerald-800 rounded-lg">
                                            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                                          </div>
                                          <div>
                                            <strong className="text-xs font-black text-emerald-900 uppercase block">Clôturé & Restitué avec succès !</strong>
                                            <span className="text-[10px] text-emerald-600 font-bold">Votre document a été récupéré en toute sécurité</span>
                                          </div>
                                        </div>

                                        <p className="text-xs text-emerald-800 leading-relaxed font-semibold">
                                          L'échange physique a été officiellement certifié par l'officier de police du commissariat partenaire. La décharge a été validée par QR code et la récompense consignée sous séquestre a été libérée et versée à l'inventeur.
                                        </p>

                                        <div className="bg-white border border-emerald-100 rounded-xl p-3 divide-y divide-slate-100 text-[11px] font-semibold text-slate-600 space-y-1.5 shadow-sm">
                                          <div className="flex justify-between items-center pb-1.5">
                                            <span>Montant de la récompense libérée :</span>
                                            <strong className="text-slate-800 font-mono font-black">{totalReward.toLocaleString('fr-FR')} FCFA</strong>
                                          </div>
                                          <div className="flex justify-between items-center pt-1.5 text-slate-500">
                                            <span>Commissariat de restitution :</span>
                                            <span className="font-bold text-slate-700">{demande.commissariatAddress?.split('(')[0].trim() || 'Commissariat Partenaire'}</span>
                                          </div>
                                        </div>

                                        {/* Testimonial Section for Loser */}
                                        <div className="border-t border-emerald-200/50 pt-4 mt-3 space-y-3">
                                          {!demande.isReviewedByLoser ? (
                                            <div className="p-3.5 bg-white border border-emerald-200/60 rounded-xl space-y-2 shadow-sm">
                                              <div className="flex items-center gap-1.5 text-indigo-900">
                                                <Sparkles className="w-4 h-4 text-indigo-600 animate-pulse" />
                                                <span className="text-xs font-bold text-slate-800">Merci de nous avoir fait confiance !</span>
                                              </div>
                                              <p className="text-[11px] text-slate-500 leading-relaxed font-semibold">
                                                Votre avis compte énormément. Souhaitez-vous partager un court témoignage sur votre expérience ? (C'est facultatif)
                                              </p>
                                              <TestimonialForm
                                                demande={demande}
                                                role="PROPRIÉTAIRE"
                                                onAddTestimonial={onAddTestimonial}
                                                setDemandes={setDemandes}
                                                fullName={currentUser.fullName}
                                              />
                                            </div>
                                          ) : demande.loserTestimonial ? (
                                            <div className="p-3 bg-white/70 border border-emerald-100 rounded-xl text-left text-[11px] text-slate-600 font-semibold space-y-1">
                                              <div className="flex justify-between items-center text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                                                <span>Votre témoignage partagé</span>
                                                <span className="flex text-amber-400 gap-0.5">
                                                  {[...Array(demande.loserRating || 5)].map((_, i) => (
                                                    <Star key={i} className="w-3 h-3 fill-amber-400" />
                                                  ))}
                                                </span>
                                              </div>
                                              <p className="italic">"{demande.loserTestimonial}"</p>
                                            </div>
                                          ) : (
                                            <div className="text-[10px] text-slate-400 italic text-center font-medium">
                                              Témoignage ignoré. Merci pour votre confiance !
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    ) : demande.isCommissariatValidated ? (
                                      <div className="p-4 bg-indigo-50 border border-indigo-200 rounded-2xl space-y-3 text-left">
                                        <div className="flex items-center gap-2.5">
                                          <div className="p-1.5 bg-indigo-600 text-white rounded-lg">
                                            <Sparkles className="w-5 h-5 animate-pulse" />
                                          </div>
                                          <div>
                                            <strong className="text-xs font-black text-indigo-950 uppercase block">
                                              Pièce remise par l'officier - En attente du scan de décharge
                                            </strong>
                                            <span className="text-[10px] text-indigo-700 font-bold">
                                              Échange physique certifié au guichet du commissariat
                                            </span>
                                          </div>
                                        </div>

                                        <p className="text-xs text-indigo-900 leading-relaxed font-medium">
                                          L'officier de police a constaté la bonne restitution physique de votre document. Le QR Code officiel a été généré sur le terminal du commissariat et l'inventeur procède actuellement au scan de décharge pour libérer les fonds et clôturer définitivement le dossier.
                                        </p>

                                        <div className="bg-white border border-indigo-100 rounded-xl p-3 text-xs space-y-1">
                                          <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block">Statut Séquestre :</span>
                                          <div className="flex justify-between items-center text-indigo-950 font-bold">
                                            <span>Consignation Récompense ({totalReward.toLocaleString('fr-FR')} FCFA)</span>
                                            <span className="text-amber-600 flex items-center gap-1">
                                              <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
                                              Libération imminente
                                            </span>
                                          </div>
                                        </div>
                                      </div>
                                    ) : demande.isDeposited ? (
                                      <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl space-y-3">
                                        <div className="flex items-center gap-2.5">
                                          <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-sm shrink-0">
                                            <Building2 className="w-4 h-4 text-emerald-600" />
                                          </div>
                                          <div>
                                            <strong className="text-xs font-black text-emerald-950 uppercase block">Votre pièce est bien déposée au commissariat !</strong>
                                            <span className="text-[10px] text-emerald-700 font-bold block mt-0.5">
                                              Déposée le <span className="underline">{demande.depositedAtDay} {demande.depositedAtDate}</span> à <span className="underline">{demande.depositedAtTime}</span>
                                            </span>
                                          </div>
                                        </div>

                                        {/* CRITICAL DEADLINE: 2 days delay indicator */}
                                        <div className="p-3 bg-white border border-emerald-100 rounded-xl space-y-1">
                                          <span className="text-[9px] font-extrabold uppercase tracking-widest text-rose-500 block">Délai réglementaire de récupération :</span>
                                          <p className="text-xs text-slate-700 font-medium">
                                            Vous devez vous rendre dans ce commissariat partenaire au plus tard le :
                                          </p>
                                          <strong className="text-rose-600 text-sm font-black block mt-1">
                                            {demande.depositDeadlineDay} {demande.depositDeadlineDate} à {demande.depositedAtTime} (Délai strict de 2 jours)
                                          </strong>
                                          <span className="text-[10px] text-slate-400 block font-semibold leading-normal mt-1">
                                            Passé ce délai de 48 heures, des frais de garde ou une notification de retour aux archives nationales pourront s'appliquer.
                                          </span>
                                        </div>

                                        {/* Codes Panel */}
                                        <div className="space-y-2 p-4.5 bg-amber-50/50 border border-amber-100 rounded-xl">
                                          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-amber-200/50">
                                            <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">Identifiant de Dossier Partagé :</span>
                                            <strong className="text-xs text-indigo-950 font-mono bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-md">
                                              {demande.id.toUpperCase().replace('DEMANDE-', 'KLT-')}
                                            </strong>
                                          </div>
                                          
                                          <div className="pt-1">
                                            <div className="space-y-0.5">
                                              <span className="text-[9px] font-bold text-amber-600 uppercase tracking-wider block">Votre Code de Retrait Sécurisé (Perdant) :</span>
                                              <strong className="text-base text-amber-950 font-mono tracking-widest block bg-white border border-amber-100 px-2.5 py-1.5 rounded-md select-all">
                                                {demande.perdantCode || demande.retrievalCode}
                                              </strong>
                                            </div>
                                          </div>
                                        </div>

                                        <div className="text-[10px] text-slate-500 font-medium leading-relaxed bg-white border border-slate-100 p-3 rounded-xl space-y-1">
                                          <p>
                                            <strong>Procédure de retrait physique :</strong> Présentez-vous au poste de l'officier de garde du commissariat avec votre <strong>Code de Retrait Sécurisé</strong> ci-dessus. 
                                          </p>
                                          <p className="text-indigo-600 font-semibold text-[9px]">
                                            L'inventeur a quant à lui un Code de Dépôt différent. L'officier de police utilisera l'ID Dossier unique <strong>{demande.id.toUpperCase().replace('DEMANDE-', 'KLT-')}</strong> pour relier vos deux flux et valider la restitution sur son terminal KLATA-Gouv.
                                          </p>
                                        </div>
                                      </div>
                                    ) : (
                                      <div className="p-4 bg-amber-50/50 border border-amber-200 rounded-2xl flex items-start gap-3">
                                        <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                                        <div className="space-y-1 text-xs text-amber-800">
                                          <strong className="font-bold uppercase block text-[10px]">En attente de dépôt par l'inventeur</strong>
                                          <p className="leading-relaxed">
                                            L'inventeur a accepté d'effectuer le dépôt au commissariat partenaire choisi proche de sa commune. Dès qu'il aura déposé le document physique à l'officier de garde, vous recevrez la date de dépôt exacte ainsi que le délai de 2 jours pour la récupérer. Vos fonds restent garantis en séquestre.
                                          </p>
                                        </div>
                                      </div>
                                    )}

                                  </div>
                                ) : (
                                  <div className="p-4 bg-indigo-50 border border-indigo-100 rounded-2xl flex items-start gap-3">
                                    <AlertCircle className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                                    <div className="space-y-1 text-xs text-indigo-800">
                                      <strong className="font-bold uppercase block text-[10px]">Séquestre des fonds actif — Attente de consignes de dépôt</strong>
                                      <p className="leading-relaxed">
                                        Votre paiement de récompense de <strong>{totalReward.toLocaleString('fr-FR')} FCFA</strong> a été séquestré avec succès par KLATA. Les fonds sont bloqués en toute sécurité. Nous attendons que l'inventeur dépose la pièce physique dans un commissariat partenaire pour vous envoyer vos consignes et codes de récupération.
                                      </p>
                                    </div>
                                  </div>
                                )
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
            </div>
          )}
        </div>

        {/* Right Column: List of loss declarations declared by user */}
        <div className="lg:col-span-5 space-y-6">
          <h3 className="text-lg font-black text-slate-800 flex items-center gap-2 text-left">
            <Clock className="w-5 h-5 text-rose-500" /> Mes Déclarations de Perte
          </h3>

          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden text-left">
            <div className="p-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Document Perdu</span>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Statut Moteur</span>
            </div>

            {myLossDeclarations.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-xs space-y-3">
                <p>Vous n'avez pas de déclaration de perte active.</p>
                <button
                  onClick={() => setActiveSection('declare-lost')}
                  className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-xs rounded-lg transition-colors cursor-pointer"
                >
                  Déclarer une perte
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {myLossDeclarations.map((dec) => {
                  const config = DOCUMENT_CONFIGS.find(c => c.id === dec.documentTypeId);
                  return (
                    <div key={dec.id} className="p-4 flex justify-between items-center hover:bg-slate-50/20 transition-all">
                      <div className="space-y-1">
                        <strong className="text-slate-800 text-xs block font-bold">
                          {config?.name || dec.documentTypeId}
                        </strong>
                        <span className="text-[10px] text-slate-400 block font-medium">
                          Nom : <span className="font-bold text-slate-600">{dec.ownerName}</span>
                        </span>
                        <span className="text-[10px] text-slate-400 block">
                          Perdu le : {dec.lostDate} à {dec.lostPlace}
                        </span>
                      </div>
                      <div>
                        <span className="inline-block text-[9px] font-extrabold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 uppercase tracking-wider">
                          Recherche Active
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Quick Informational Guide */}
          <div className="bg-gradient-to-br from-slate-900 to-slate-800 text-slate-200 rounded-3xl p-6 shadow-xl space-y-4 text-left">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
              <strong className="text-sm font-black text-white uppercase tracking-wider">Règles de Sécurité</strong>
            </div>
            <ul className="space-y-2 text-xs text-slate-300">
              <li className="flex items-start gap-2">
                <span className="text-rose-400 font-bold">•</span>
                <span><strong>Zéro contact physique sauvage :</strong> La restitution se fait impérativement dans un de nos commissariats de police partenaires.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-rose-400 font-bold">•</span>
                <span><strong>Sûreté financière :</strong> Les fonds de récompense sont conservés en séquestre neutre et ne sont reversés qu'après certification par l'officier de garde.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-rose-400 font-bold">•</span>
                <span><strong>Délai légal :</strong> Vous disposez de 2 jours à compter du dépôt pour aller chercher votre document avec votre Code de Retrait.</span>
              </li>
            </ul>
          </div>

        </div>
      </div>

      {/* Historique des transactions */}
      <TransactionHistory
        role="PERDANT"
        demandes={demandes}
        billingOperator={selectedOperator}
        billingPhone={paymentPhone}
      />

      {/* Simplified Payment Escrow Modal */}
      <AnimatePresence>
        {payingDemande && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex justify-center items-start sm:items-center p-4 bg-slate-950/80 backdrop-blur-sm overflow-y-auto"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl border border-slate-100 shadow-2xl w-full max-w-lg overflow-hidden flex flex-col text-left font-sans max-h-[calc(100vh-2rem)] my-auto"
            >
              {/* Header */}
              <div className="bg-slate-50 border-b border-slate-100 p-5 flex items-center justify-between shrink-0">
                <div>
                  <h3 className="text-base font-black text-slate-900 tracking-tight flex items-center gap-2">
                    <Lock className="w-4 h-4 text-rose-500" />
                    Consignation de Récompense
                  </h3>
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                    KLATA-Secure — Séquestre d'Intérêt Public
                  </p>
                </div>
                <button
                  onClick={() => setPayingDemande(null)}
                  className="p-1.5 hover:bg-slate-200/60 rounded-xl text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Body */}
              {paymentStep === 'input' && (
                <div className="p-6 space-y-5 overflow-y-auto flex-1">
                  {/* Document details box */}
                  <div className="p-4 bg-slate-50 border border-slate-200/60 rounded-2xl space-y-1">
                    <span className="text-[9px] font-black uppercase tracking-wider text-slate-400">Document Concerné</span>
                    <strong className="text-slate-800 text-sm block font-black">{payingDemande.docName}</strong>
                    <p className="text-xs text-slate-500 font-semibold">
                      Inscrit au nom de : <span className="text-slate-700 font-bold">{payingDemande.ownerName}</span>
                    </p>
                  </div>

                  {/* Financial Breakdown */}
                  <div className="space-y-2">
                    <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block">Détail du Séquestre</span>
                    <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 divide-y divide-slate-100 space-y-2.5 text-xs font-semibold text-slate-600 shadow-inner">
                      {(() => {
                        const modalDocConfig = payingDemande ? DOCUMENT_CONFIGS.find(c => 
                          payingDemande.docName.toLowerCase().includes(c.id) || 
                          c.name.toLowerCase().includes(payingDemande.docName.toLowerCase()) ||
                          (payingDemande.docName.toLowerCase().includes('cni') && c.id === 'cni') ||
                          (payingDemande.docName.toLowerCase().includes('permis') && c.id === 'license') ||
                          (payingDemande.docName.toLowerCase().includes('passeport') && c.id === 'passport') ||
                          (payingDemande.docName.toLowerCase().includes('carte bancaire') && c.id === 'bank-card')
                        ) : null;
                        const modalPricing = payingDemande ? getDocumentPricing(modalDocConfig?.id || payingDemande.docName, false) : null;
                        return (
                          <>
                            <div className="flex justify-between items-center">
                              <span className="flex items-center gap-1.5 text-slate-500">
                                <Coins className="w-3.5 h-3.5 text-slate-400" /> Récompense Inventeur :
                              </span>
                              <strong className="text-slate-800 font-mono font-black">
                                {modalPricing ? modalPricing.inventorShare.toLocaleString('fr-FR') : '0'} FCFA
                              </strong>
                            </div>
                            <div className="flex justify-between items-center pt-2.5">
                              <span className="flex items-center gap-1.5 text-slate-500">
                                <ShieldCheck className="w-3.5 h-3.5 text-indigo-500" /> Frais de Service KLATA :
                              </span>
                              <strong className="text-slate-700 font-mono font-bold">
                                {modalPricing ? modalPricing.klataCommission.toLocaleString('fr-FR') : '0'} FCFA
                              </strong>
                            </div>
                          </>
                        );
                      })()}
                      <div className="flex justify-between items-center pt-2.5 text-slate-900 border-t border-slate-200/60 font-black">
                        <span className="flex items-center gap-1.5 text-slate-800 uppercase tracking-wide text-[10px]">
                          Total à consigner :
                        </span>
                        <strong className="font-mono text-base font-black text-rose-600">{paymentTotalReward.toLocaleString('fr-FR')} FCFA</strong>
                      </div>
                    </div>
                  </div>

                  {/* Trust Explanation Warning Box */}
                  <div className="p-4 bg-indigo-50/50 border border-indigo-100 rounded-2xl space-y-2 text-xs text-indigo-950 font-medium leading-relaxed">
                    <div className="flex items-center gap-2 text-indigo-900 font-black text-[10px] uppercase tracking-wider">
                      <ShieldCheck className="w-4 h-4 text-indigo-600" /> Garantie de neutralité financière
                    </div>
                    <p className="text-slate-600 text-[11px] leading-relaxed">
                      Vos fonds sont bloqués de manière neutre par KLATA sous le contrôle des autorités de police partenaires. L'inventeur ne peut pas toucher à ces fonds tant que vous n'avez pas validé et récupéré votre pièce d'identité en sa présence au commissariat. En cas de non-dépôt, vous êtes remboursé à 100%.
                    </p>
                  </div>

                  {/* Operator Selection */}
                  <div className="space-y-2">
                    <label className="text-[9px] font-black uppercase tracking-wider text-slate-400 block">Opérateur de paiement Mobile Money</label>
                    <div className="grid grid-cols-4 gap-2">
                      {[
                        { 
                          id: 'wave', 
                          name: 'Wave', 
                          img: 'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/bf/f9/f8/bff9f874-954a-58f8-bca4-d62f84b609c1/AppIcon-0-0-1x_U007emarketing-0-5-0-85-220.png/230x0w.webp',
                          color: 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700',
                          activeColor: 'border-sky-500 bg-sky-50/50 ring-2 ring-sky-100 text-sky-950'
                        },
                        { 
                          id: 'orange', 
                          name: 'Orange', 
                          img: 'https://is1-ssl.mzstatic.com/image/thumb/Purple122/v4/64/00/ec/6400ec52-c67d-9bc7-e325-18ffdf294bf8/AppIcon-0-0-1x_U007emarketing-0-0-0-7-0-0-sRGB-0-0-0-GLES2_U002c0-512MB-85-220-0-0.png/230x0w.webp',
                          color: 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700',
                          activeColor: 'border-orange-500 bg-orange-50/50 ring-2 ring-orange-100 text-orange-950'
                        },
                        { 
                          id: 'mtn', 
                          name: 'MTN', 
                          img: 'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/4a/da/81/4ada818d-69b7-ea26-8090-e5bf3a71b315/AppIcon_User-0-1x_U007emarketing-0-10-0-85-220.png/230x0w.webp',
                          color: 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700',
                          activeColor: 'border-yellow-500 bg-yellow-50/50 ring-2 ring-yellow-100 text-amber-950'
                        },
                        { 
                          id: 'moov', 
                          name: 'Moov', 
                          img: 'https://is1-ssl.mzstatic.com/image/thumb/Purple112/v4/d9/b4/eb/d9b4ebd1-7290-7d31-419b-f11b2cb6dfa9/AppIcon-0-0-1x_U007emarketing-0-0-0-10-0-0-sRGB-0-0-0-GLES2_U002c0-512MB-85-220-0-0.png/230x0w.webp',
                          color: 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700',
                          activeColor: 'border-emerald-500 bg-emerald-50/50 ring-2 ring-emerald-100 text-emerald-950'
                        }
                      ].map(op => (
                        <button
                          key={op.id}
                          onClick={() => setSelectedOperator(op.id)}
                          className={`p-2 rounded-xl text-[9px] font-extrabold transition-all border cursor-pointer text-center flex flex-col items-center justify-center gap-1 ${
                            selectedOperator === op.id ? op.activeColor + ' shadow-sm' : op.color
                          }`}
                        >
                          <img 
                            src={op.img} 
                            alt={`${op.name} logo`}
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-lg object-cover shadow-sm shrink-0"
                          />
                          <span>{op.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Phone input */}
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black uppercase tracking-wider text-slate-400 block">Numéro de facturation Mobile Money</label>
                    <input 
                      type="tel"
                      value={paymentPhone}
                      onChange={(e) => setPaymentPhone(e.target.value)}
                      placeholder="+225 07 00 00 00 00"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-800 font-bold focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 transition-all font-mono"
                    />
                  </div>

                  {/* CTA */}
                  <button
                    onClick={handleConfirmEscrowPayment}
                    className="w-full py-3 bg-rose-600 hover:bg-rose-700 text-white text-xs font-black rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-rose-950/20 uppercase tracking-wider font-sans"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    Bloquer les fonds sous séquestre sécurisé
                  </button>
                </div>
              )}

              {/* Processing Flow */}
              {paymentStep === 'processing' && (
                <div className="p-8 text-center space-y-6 flex flex-col items-center justify-center min-h-[300px] overflow-y-auto flex-1">
                  <div className="w-16 h-16 rounded-full bg-indigo-50 border-2 border-indigo-100 flex items-center justify-center relative shrink-0">
                    <span className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></span>
                  </div>
                  <div className="space-y-2">
                    <h4 className="text-sm font-black text-slate-900 tracking-tight uppercase">Traitement Sécurisé en cours</h4>
                    <p className="text-xs text-slate-500 font-medium max-w-sm leading-relaxed min-h-[40px]">
                      {simulationStatus}
                    </p>
                  </div>
                  <div className="p-3 bg-indigo-50 rounded-xl text-[10px] text-indigo-800 font-bold leading-normal max-w-xs shrink-0">
                    Protocole de séquestre KLATA-Secure v2.1 actif. Vos fonds sont assurés par nos partenaires bancaires agréés.
                  </div>
                </div>
              )}

              {/* Success Flow */}
              {paymentStep === 'success' && (
                <div className="p-8 text-center space-y-6 flex flex-col items-center justify-center min-h-[350px] overflow-y-auto flex-1">
                  <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shadow-inner shrink-0">
                    <Check className="w-8 h-8 stroke-[3]" />
                  </div>
                  <div className="space-y-2">
                    <h4 className="text-base font-black text-slate-900 tracking-tight uppercase">Fonds consignés avec succès !</h4>
                    <p className="text-xs text-slate-500 font-medium max-w-sm leading-relaxed">
                      La somme de <strong className="text-slate-800">{paymentTotalReward.toLocaleString('fr-FR')} FCFA</strong> est désormais verrouillée sous séquestre neutre. L'inventeur a reçu une notification de garantie et peut maintenant procéder au dépôt physique au commissariat.
                    </p>
                  </div>

                  <div className="p-4 bg-slate-50 border border-slate-100 rounded-2xl w-full text-xs text-slate-600 font-semibold space-y-2 divide-y divide-slate-100 shadow-inner">
                    <div className="flex justify-between items-center pb-2">
                      <span className="text-slate-400">Bénéficiaire final :</span>
                      <span className="text-slate-800 font-black">L'inventeur (après restitution)</span>
                    </div>
                    <div className="flex justify-between items-center pt-2">
                      <span className="text-slate-400">Organisme de contrôle :</span>
                      <span className="text-indigo-600 font-black">Police Nationale (Commissariat)</span>
                    </div>
                  </div>

                  <button
                    onClick={() => setPayingDemande(null)}
                    className="w-full py-3 bg-slate-900 hover:bg-slate-800 active:scale-98 text-white text-xs font-black rounded-xl transition-all cursor-pointer uppercase tracking-wider shrink-0"
                  >
                    Fermer et suivre le dépôt
                  </button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Active QR Code Pass Modal */}
      {activeQrModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/80 backdrop-blur-sm flex justify-center items-start sm:items-center p-4">
          <div className="bg-white text-slate-800 rounded-3xl border border-slate-100 shadow-2xl w-full max-w-sm overflow-hidden animate-fade-in text-center my-auto">
            {/* Header */}
            <div className="p-5 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <QrCode className="w-5 h-5 text-indigo-600" />
                <span className="font-extrabold text-xs uppercase tracking-wider text-slate-700">{activeQrModal.title}</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveQrModal(null)}
                className="text-slate-400 hover:text-slate-600 text-xs font-bold bg-slate-200/60 hover:bg-slate-200/90 p-1.5 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Content / QR Body */}
            <div className="p-6 space-y-5">
              <div className="bg-indigo-50/50 border border-indigo-100/60 rounded-2xl p-4.5 space-y-1">
                <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Identifiant Dossier</span>
                <strong className="text-sm text-indigo-950 font-mono block tracking-widest">{activeQrModal.dossierId}</strong>
              </div>

              {/* Dynamic QR Code from API */}
              <div className="w-48 h-48 bg-white border border-slate-200 rounded-2xl p-3 mx-auto flex items-center justify-center shadow-inner relative group animate-scale-in">
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(activeQrModal.code)}`}
                  alt="Code QR de retrait"
                  className="w-full h-full object-contain"
                  referrerPolicy="no-referrer"
                />
              </div>

              <div className="space-y-1">
                <span className="text-[10px] font-extrabold text-indigo-600 uppercase tracking-widest block">Code Sécurisé</span>
                <strong className="text-base text-slate-900 font-mono tracking-widest block bg-slate-50 border border-slate-200/60 py-2 rounded-xl select-all">
                  {activeQrModal.code}
                </strong>
              </div>

              <p className="text-[10px] text-slate-500 leading-relaxed font-semibold max-w-xs mx-auto">
                {activeQrModal.subtitle}
              </p>
            </div>

            {/* Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setActiveQrModal(null)}
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black rounded-xl transition-all cursor-pointer uppercase tracking-wider"
              >
                Fermer l'Aperçu
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
