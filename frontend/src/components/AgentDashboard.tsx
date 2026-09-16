import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Shield, 
  Clock, 
  AlertTriangle, 
  Phone, 
  MapPin, 
  Search, 
  Building2, 
  CheckCircle2, 
  Users, 
  Calendar, 
  ArrowRight, 
  Plus, 
  AlertCircle,
  FileText,
  Bookmark,
  Bell,
  RefreshCw,
  TrendingUp,
  SlidersHorizontal
} from 'lucide-react';

// Interfaces pour le typage des données du tableau de bord
interface UrgentRequest {
  id: string;
  documentType: string;
  ownerName: string;
  lostDate: string;
  lostPlace: string;
  urgencyReason: string;
  rewardAmount: number;
  status: 'Alerte Active' | 'Recherche En Cours' | 'Localisé';
  severity: 'CRITIQUE' | 'HAUTE' | 'MOYENNE';
}

interface PoliceStation {
  id: string;
  nom: string;
  commune: string;
  adresse: string;
  telephone: string;
  horairesSemaine: string;
  horairesWeekEnd: string;
  statusOuverture: 'OUVERT' | 'FERMÉ';
  zoneSecteur: string;
}

export default function AgentDashboard() {
  // Liste des demandes urgentes simulées de documents perdus de haute priorité
  const [urgentRequests, setUrgentRequests] = useState<UrgentRequest[]>([
    {
      id: 'URG-773',
      documentType: "Passeport Biométrique",
      ownerName: "Dr. Alassane Diop",
      lostDate: "2026-07-16",
      lostPlace: "Aéroport Félix-Houphouët-Boigny, Port-Bouët",
      urgencyReason: "Départ médical d'urgence prévu le 21 juillet pour une conférence chirurgicale.",
      rewardAmount: 25000,
      status: 'Alerte Active',
      severity: 'CRITIQUE'
    },
    {
      id: 'URG-402',
      documentType: "Carte Nationale d'Identité (CNI)",
      ownerName: "Marie-Chantal Koffi",
      lostDate: "2026-07-17",
      lostPlace: "Zone 4, Marcory, Abidjan",
      urgencyReason: "Dossier de candidature de concours d'entrée à la fonction publique se clôturant le 20 juillet.",
      rewardAmount: 10000,
      status: 'Recherche En Cours',
      severity: 'HAUTE'
    },
    {
      id: 'URG-119',
      documentType: "Permis de Conduire",
      ownerName: "Amadou Touré (Chauffeur professionnel)",
      lostDate: "2026-07-15",
      lostPlace: "Gare de Bassam, Treichville",
      urgencyReason: "Menace de licenciement par son employeur s'il ne présente pas sa pièce d'ici lundi matin.",
      rewardAmount: 15000,
      status: 'Alerte Active',
      severity: 'HAUTE'
    },
    {
      id: 'URG-551',
      documentType: "Carte d'Assurance Maladie Universelle (CMU)",
      ownerName: "Bamba Lassina (Retraité)",
      lostDate: "2026-07-14",
      lostPlace: "CHU de Cocody",
      urgencyReason: "Prise en charge indispensable pour traitement de dialyse hebdomadaire programmé.",
      rewardAmount: 5000,
      status: 'Localisé',
      severity: 'CRITIQUE'
    },
    {
      id: 'URG-208',
      documentType: "Diplôme de Baccalauréat original",
      ownerName: "Evelyne N'Guessan",
      lostDate: "2026-07-13",
      lostPlace: "Plateau, Cité Administrative",
      urgencyReason: "Dépôt d'inscription pour bourse universitaire étrangère d'excellence.",
      rewardAmount: 20000,
      status: 'Recherche En Cours',
      severity: 'MOYENNE'
    }
  ]);

  // Liste des autres postes de police partenaires avec leurs horaires précis d'ouverture
  const [policeStations] = useState<PoliceStation[]>([
    {
      id: 'POL-01',
      nom: "1er Arrondissement - Plateau",
      commune: "Plateau",
      adresse: "Avenue Delafosse, à côté du Trésor public, Abidjan",
      telephone: "+225 27 20 21 21 00",
      horairesSemaine: "07h30 - 17h30 (Service Continu)",
      horairesWeekEnd: "08h00 - 12h00 (Permanence restreinte)",
      statusOuverture: 'OUVERT',
      zoneSecteur: "Abidjan Centre"
    },
    {
      id: 'POL-12',
      nom: "12ème Arrondissement - Cocody Two Plateaux",
      commune: "Cocody",
      adresse: "Boulevard Latrille, face au supermarché Sococé, Abidjan",
      telephone: "+225 27 22 41 33 11",
      horairesSemaine: "07h30 - 17h30",
      horairesWeekEnd: "Fermé (Urgences via 111)",
      statusOuverture: 'OUVERT',
      zoneSecteur: "Abidjan Est"
    },
    {
      id: 'POL-02',
      nom: "2ème Arrondissement - Treichville",
      commune: "Treichville",
      adresse: "Rue 12, non loin de la Clinique Hôtel Dieu, Abidjan",
      telephone: "+225 27 21 24 18 18",
      horairesSemaine: "07h30 - 17h30",
      horairesWeekEnd: "08h00 - 12h00 (Garde administrative)",
      statusOuverture: 'OUVERT',
      zoneSecteur: "Abidjan Sud"
    },
    {
      id: 'POL-16',
      nom: "16ème Arrondissement - Yopougon",
      commune: "Yopougon",
      adresse: "Secteur Selmer, près de la Mairie annexe, Abidjan",
      telephone: "+225 27 23 45 60 99",
      horairesSemaine: "07h30 - 17h30",
      horairesWeekEnd: "Fermé",
      statusOuverture: 'OUVERT',
      zoneSecteur: "Abidjan Ouest"
    },
    {
      id: 'POL-04',
      nom: "4ème Arrondissement - Zone 4 Marcory",
      commune: "Marcory",
      adresse: "Rue Pierre et Marie Curie, Abidjan",
      telephone: "+225 27 21 25 32 32",
      horairesSemaine: "07h30 - 18h00",
      horairesWeekEnd: "09h00 - 13h00 (Permanence)",
      statusOuverture: 'OUVERT',
      zoneSecteur: "Abidjan Sud"
    },
    {
      id: 'POL-03',
      nom: "3ème Arrondissement - Adjamé",
      commune: "Adjamé",
      adresse: "Près de la Mairie d'Adjamé et de la gare routière, Abidjan",
      telephone: "+225 27 20 37 12 14",
      horairesSemaine: "07h30 - 17h30 (Service Continu)",
      horairesWeekEnd: "08h00 - 12h00",
      statusOuverture: 'OUVERT',
      zoneSecteur: "Abidjan Nord"
    }
  ]);

  // États pour la recherche et les filtres
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<string>('TOUS');
  const [selectedStation, setSelectedStation] = useState<PoliceStation | null>(policeStations[0]);

  // État de chargement fictif pour le bouton rafraîchir
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Formulaire d'ajout rapide d'alerte urgente en démo
  const [showAddAlertModal, setShowAddAlertModal] = useState(false);
  const [newAlertDoc, setNewAlertDoc] = useState('Passeport');
  const [newAlertOwner, setNewAlertOwner] = useState('');
  const [newAlertReason, setNewAlertReason] = useState('');
  const [newAlertPlace, setNewAlertPlace] = useState('');
  const [newAlertSeverity, setNewAlertSeverity] = useState<'CRITIQUE' | 'HAUTE' | 'MOYENNE'>('HAUTE');

  const handleRefresh = () => {
    setIsRefreshing(true);
    setTimeout(() => {
      setIsRefreshing(false);
    }, 800);
  };

  const handleUpdateStatus = (id: string, newStatus: 'Alerte Active' | 'Recherche En Cours' | 'Localisé') => {
    setUrgentRequests(prev => prev.map(req => {
      if (req.id === id) {
        return { ...req, status: newStatus };
      }
      return req;
    }));
  };

  const handleCreateAlert = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAlertOwner.trim() || !newAlertReason.trim()) return;

    const newAlert: UrgentRequest = {
      id: `URG-${Math.floor(100 + Math.random() * 900)}`,
      documentType: newAlertDoc,
      ownerName: newAlertOwner,
      lostDate: new Date().toISOString().split('T')[0],
      lostPlace: newAlertPlace || "Non spécifié, Abidjan",
      urgencyReason: newAlertReason,
      rewardAmount: newAlertSeverity === 'CRITIQUE' ? 20000 : newAlertSeverity === 'HAUTE' ? 10000 : 5000,
      status: 'Alerte Active',
      severity: newAlertSeverity
    };

    setUrgentRequests(prev => [newAlert, ...prev]);
    setShowAddAlertModal(false);
    // Réinitialisation
    setNewAlertOwner('');
    setNewAlertReason('');
    setNewAlertPlace('');
  };

  // Filtrage des demandes urgentes
  const filteredRequests = urgentRequests.filter(req => {
    const matchesSearch = 
      req.ownerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      req.documentType.toLowerCase().includes(searchQuery.toLowerCase()) ||
      req.urgencyReason.toLowerCase().includes(searchQuery.toLowerCase()) ||
      req.id.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesSeverity = severityFilter === 'TOUS' || req.severity === severityFilter;

    return matchesSearch && matchesSeverity;
  });

  return (
    <div className="space-y-8 animate-fade-in text-left">
      {/* 1. Résumé statistique en bandeau */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 text-white flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-[10px] uppercase font-mono tracking-wider text-slate-400 font-bold">Poste de Garde</span>
            <h4 className="text-sm font-black font-sans leading-tight">12ème Arr. Cocody</h4>
          </div>
          <div className="w-9 h-9 bg-slate-800 rounded-xl flex items-center justify-center border border-slate-700">
            <Shield className="w-5 h-5 text-indigo-400" />
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 text-white flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-[10px] uppercase font-mono tracking-wider text-slate-400 font-bold">Alertes Actives</span>
            <h4 className="text-lg font-black font-mono leading-tight text-red-400">
              {urgentRequests.filter(r => r.status === 'Alerte Active').length}
            </h4>
          </div>
          <div className="w-9 h-9 bg-red-950/30 rounded-xl flex items-center justify-center border border-red-900/30">
            <AlertTriangle className="w-5 h-5 text-red-400" />
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 text-white flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-[10px] uppercase font-mono tracking-wider text-slate-400 font-bold">Garde-Pièces Actif</span>
            <h4 className="text-lg font-black font-mono leading-tight text-emerald-400">148 documents</h4>
          </div>
          <div className="w-9 h-9 bg-emerald-950/30 rounded-xl flex items-center justify-center border border-emerald-900/30">
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 text-white flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-[10px] uppercase font-mono tracking-wider text-slate-400 font-bold">Réseau Postes CI</span>
            <h4 className="text-lg font-black font-mono leading-tight text-indigo-400">6 Interconnectés</h4>
          </div>
          <div className="w-9 h-9 bg-indigo-950/30 rounded-xl flex items-center justify-center border border-indigo-900/30">
            <Building2 className="w-5 h-5 text-indigo-400" />
          </div>
        </div>
      </div>

      {/* 2. Bloc Principal : Demandes Urgentes */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Colonne gauche (2/3) : Liste des demandes urgentes */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-slate-200">
            <div className="space-y-0.5">
              <h3 className="text-sm font-black text-slate-950 uppercase tracking-wide flex items-center gap-1.5">
                <AlertCircle className="w-4.5 h-4.5 text-red-500" />
                Demandes Citoyennes & Alertes Urgentes
              </h3>
              <p className="text-[11px] text-slate-500 font-medium">
                Vérifiez ces documents de haute priorité lors de tout enregistrement au guichet.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowAddAlertModal(true)}
                className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[10px] uppercase tracking-wider rounded-lg transition-colors cursor-pointer flex items-center gap-1 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" /> Signaler une urgence
              </button>
              
              <button
                onClick={handleRefresh}
                disabled={isRefreshing}
                className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg transition-all cursor-pointer"
                title="Rafraîchir"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Recherche & Filtres */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                <Search className="w-4 h-4" />
              </span>
              <input
                type="text"
                placeholder="Rechercher un titulaire, type ou ID d'alerte..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 placeholder-slate-400 outline-none focus:ring-1 focus:ring-indigo-500 transition-all"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">Priorité :</span>
              <select
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-xl text-[11px] font-semibold text-slate-700 outline-none focus:ring-1 focus:ring-indigo-500 transition-all"
              >
                <option value="TOUS">Toutes</option>
                <option value="CRITIQUE">CRITIQUE</option>
                <option value="HAUTE">HAUTE</option>
                <option value="MOYENNE">MOYENNE</option>
              </select>
            </div>
          </div>

          {/* Liste des alertes */}
          <div className="space-y-3">
            <AnimatePresence mode="popLayout">
              {filteredRequests.length > 0 ? (
                filteredRequests.map((request) => (
                  <motion.div
                    key={request.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className={`bg-white border rounded-2xl p-4 transition-all relative overflow-hidden ${
                      request.status === 'Localisé' 
                        ? 'border-emerald-200 bg-emerald-50/10' 
                        : request.severity === 'CRITIQUE'
                        ? 'border-l-4 border-l-red-500 border-slate-200'
                        : 'border-l-4 border-l-amber-500 border-slate-200'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
                      <div className="space-y-1.5 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[9px] font-mono font-bold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                            {request.id}
                          </span>
                          
                          <span className={`text-[9px] font-mono font-black px-2 py-0.5 rounded-full ${
                            request.severity === 'CRITIQUE'
                              ? 'bg-red-100 text-red-800'
                              : request.severity === 'HAUTE'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-indigo-100 text-indigo-800'
                          }`}>
                            {request.severity}
                          </span>

                          <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                            request.status === 'Localisé'
                              ? 'bg-emerald-100 text-emerald-800'
                              : request.status === 'Alerte Active'
                              ? 'bg-red-50 text-red-600 animate-pulse'
                              : 'bg-slate-100 text-slate-700'
                          }`}>
                            {request.status}
                          </span>
                        </div>

                        <div>
                          <h4 className="text-xs font-black text-slate-900 leading-tight">
                            {request.documentType} — <span className="text-indigo-600 font-extrabold">{request.ownerName}</span>
                          </h4>
                          
                          <p className="text-[11px] text-slate-600 font-semibold leading-relaxed mt-1">
                            {request.urgencyReason}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[10px] text-slate-500 font-semibold pt-1 border-t border-slate-100">
                          <div className="flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>Perdu à: <span className="text-slate-700">{request.lostPlace}</span></span>
                          </div>
                          <div className="flex items-center gap-1">
                            <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>Signalé: <span className="text-slate-700">{request.lostDate}</span></span>
                          </div>
                        </div>
                      </div>

                      {/* Section actions et récompense de l'alerte */}
                      <div className="sm:text-right flex sm:flex-col justify-between sm:justify-start items-center sm:items-end gap-3 w-full sm:w-auto shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                        <div className="space-y-0.5">
                          <span className="text-[9px] uppercase tracking-wider text-slate-400 font-bold block">Récompense promise</span>
                          <strong className="text-xs font-black text-emerald-600 font-mono block">
                            {request.rewardAmount.toLocaleString('fr-FR')} FCFA
                          </strong>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {request.status !== 'Localisé' ? (
                            <button
                              onClick={() => handleUpdateStatus(request.id, 'Localisé')}
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] rounded-lg transition-colors cursor-pointer"
                            >
                              Marquer trouvé (Localisé)
                            </button>
                          ) : (
                            <button
                              onClick={() => handleUpdateStatus(request.id, 'Alerte Active')}
                              className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[10px] rounded-lg transition-colors cursor-pointer"
                            >
                              Relancer l'alerte
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                ))
              ) : (
                <div className="p-8 text-center bg-white border border-slate-200 rounded-3xl space-y-2">
                  <Bookmark className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-xs font-black text-slate-800">Aucune alerte urgente ne correspond à vos filtres.</p>
                  <p className="text-[10px] text-slate-400">Utilisez la recherche ci-dessus ou ajustez le niveau de priorité.</p>
                </div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Colonne droite (1/3) : Horaires & Postes de Police Partenaires */}
        <div className="space-y-5">
          {/* Bloc d'aide / Notice d'exploitation */}
          <div className="bg-indigo-950 text-white rounded-2xl p-4 border border-indigo-900 space-y-3 shadow-md relative overflow-hidden">
            <div className="absolute right-0 bottom-0 translate-x-4 translate-y-4 w-24 h-24 bg-indigo-800/20 rounded-full blur-2xl pointer-events-none" />
            
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-indigo-400 shrink-0" />
              <h4 className="text-xs font-black uppercase tracking-wider text-indigo-300">Rappels d'Interconnexion</h4>
            </div>
            
            <p className="text-[11px] leading-relaxed text-indigo-200 font-medium">
              Si un usager se présente avec un document appartenant à un autre arrondissement, veuillez utiliser l'annuaire ci-dessous pour confirmer leurs heures réelles d'ouverture avant de réorienter l'usager.
            </p>
          </div>

          {/* Annuaire des postes et horaires */}
          <div className="bg-white border border-slate-200 rounded-3xl p-5 space-y-4 shadow-sm">
            <div className="space-y-0.5">
              <h3 className="text-xs font-black text-slate-950 uppercase tracking-widest font-mono flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-indigo-600" />
                Postes Partenaires CI
              </h3>
              <p className="text-[10px] text-slate-500 font-semibold">
                Horaires d'ouverture & de garde administrative à Abidjan.
              </p>
            </div>

            {/* Liste des postes simplifiée */}
            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
              {policeStations.map((station) => (
                <button
                  key={station.id}
                  onClick={() => setSelectedStation(station)}
                  className={`w-full p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                    selectedStation?.id === station.id
                      ? 'border-indigo-600 bg-indigo-50/40 shadow-sm'
                      : 'border-slate-100 hover:border-slate-300 bg-slate-50/20'
                  }`}
                >
                  <div className="space-y-0.5 min-w-0">
                    <h4 className="text-xs font-extrabold text-slate-900 truncate">
                      {station.nom}
                    </h4>
                    <p className="text-[10px] text-slate-400 font-mono font-medium truncate">
                      {station.commune} • {station.telephone}
                    </p>
                  </div>
                  
                  <div className="shrink-0 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    <span className="text-[9px] font-mono font-extrabold text-slate-400">
                      OUVERT
                    </span>
                  </div>
                </button>
              ))}
            </div>

            {/* Vue détaillée du poste sélectionné */}
            <AnimatePresence mode="wait">
              {selectedStation && (
                <motion.div
                  key={selectedStation.id}
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="bg-slate-900 text-white rounded-2xl p-4 border border-slate-800 space-y-3 mt-2"
                >
                  <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-2">
                    <div className="space-y-0.5">
                      <span className="text-[9px] font-mono uppercase tracking-widest text-indigo-400 font-bold block">
                        DÉTAILS DU POSTE PARTENAIRE
                      </span>
                      <strong className="text-xs font-black text-white block">
                        {selectedStation.nom}
                      </strong>
                    </div>
                  </div>

                  <div className="space-y-2 text-[11px] font-semibold">
                    <div className="space-y-0.5">
                      <span className="text-slate-400 text-[10px] block font-bold uppercase tracking-wider">Horaires Semaine (L-V)</span>
                      <p className="text-slate-200 font-mono">{selectedStation.horairesSemaine}</p>
                    </div>

                    <div className="space-y-0.5">
                      <span className="text-slate-400 text-[10px] block font-bold uppercase tracking-wider">Gardes de Week-end</span>
                      <p className="text-slate-200 font-mono">{selectedStation.horairesWeekEnd}</p>
                    </div>

                    <div className="space-y-0.5">
                      <span className="text-slate-400 text-[10px] block font-bold uppercase tracking-wider">Adresse exacte</span>
                      <p className="text-slate-300 leading-normal">{selectedStation.adresse}</p>
                    </div>

                    <div className="flex justify-end pt-1">
                      <a
                        href={`tel:${selectedStation.telephone.replace(/\s+/g, '')}`}
                        className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-black rounded-lg transition-all flex items-center gap-1"
                      >
                        <Phone className="w-3 h-3 text-indigo-200" /> Appeler le secrétariat
                      </a>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

      </div>

      {/* 3. Modal d'ajout rapide d'alerte urgente */}
      <AnimatePresence>
        {showAddAlertModal && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white border border-slate-200 rounded-3xl overflow-hidden max-w-md w-full shadow-xl"
            >
              <div className="p-5 bg-slate-900 border-b border-slate-800 text-white flex items-center justify-between">
                <div className="space-y-0.5">
                  <h3 className="text-sm font-black tracking-tight">Signaler un document de haute priorité</h3>
                  <p className="text-[10px] text-slate-400">Ajout d'une alerte critique pour le contrôle des agents.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddAlertModal(false)}
                  className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer text-xs font-bold"
                >
                  Fermer
                </button>
              </div>

              <form onSubmit={handleCreateAlert} className="p-5 space-y-4 text-left">
                {/* Type */}
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Nature du document</label>
                  <select
                    value={newAlertDoc}
                    onChange={(e) => setNewAlertDoc(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:bg-white focus:ring-1 focus:ring-indigo-500 transition-all"
                  >
                    <option value="Passeport Biométrique">Passeport Biométrique</option>
                    <option value="Carte Nationale d'Identité">Carte Nationale d'Identité (CNI)</option>
                    <option value="Permis de Conduire">Permis de Conduire</option>
                    <option value="Carte d'Assurance Maladie (CMU)">Carte d'Assurance Maladie (CMU)</option>
                    <option value="Diplôme original d'État">Diplôme original d'État</option>
                  </select>
                </div>

                {/* Nom */}
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Nom complet du Titulaire</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Dr. Alassane Diop"
                    value={newAlertOwner}
                    onChange={(e) => setNewAlertOwner(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 placeholder-slate-400 outline-none focus:bg-white focus:ring-1 focus:ring-indigo-500 transition-all"
                  />
                </div>

                {/* Lieu */}
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Lieu de perte probable</label>
                  <input
                    type="text"
                    placeholder="Ex: CHU de Cocody, Aéroport..."
                    value={newAlertPlace}
                    onChange={(e) => setNewAlertPlace(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 placeholder-slate-400 outline-none focus:bg-white focus:ring-1 focus:ring-indigo-500 transition-all"
                  />
                </div>

                {/* Raison urgence */}
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Motif critique de l'urgence</label>
                  <textarea
                    required
                    rows={2}
                    placeholder="Ex: Voyage médical programmé ou examen de concours d'État imminent."
                    value={newAlertReason}
                    onChange={(e) => setNewAlertReason(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 placeholder-slate-400 outline-none focus:bg-white focus:ring-1 focus:ring-indigo-500 transition-all resize-none"
                  />
                </div>

                {/* Sévérité */}
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Niveau d'Urgence</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['CRITIQUE', 'HAUTE', 'MOYENNE'] as const).map((sev) => (
                      <button
                        key={sev}
                        type="button"
                        onClick={() => setNewAlertSeverity(sev)}
                        className={`py-1.5 rounded-lg text-[10px] font-black uppercase transition-all cursor-pointer border ${
                          newAlertSeverity === sev
                            ? 'bg-slate-900 border-slate-900 text-white shadow-xs'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {sev}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Submit */}
                <button
                  type="submit"
                  className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs uppercase tracking-wider rounded-xl transition-all shadow-sm shadow-indigo-100 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Enregistrer l'urgence
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
