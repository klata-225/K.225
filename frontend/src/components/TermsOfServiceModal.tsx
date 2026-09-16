import React, { useState } from 'react';
import { 
  ShieldCheck, 
  Scale, 
  FileText, 
  Lock, 
  Building2, 
  AlertTriangle, 
  CheckCircle2, 
  X, 
  ChevronRight, 
  Search, 
  Users, 
  Banknote, 
  BadgeAlert,
  Clock,
  QrCode
} from 'lucide-react';

interface TermsOfServiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'cgu' | 'privacy' | 'antifraud';
}

export default function TermsOfServiceModal({ 
  isOpen, 
  onClose,
  initialTab = 'cgu'
}: TermsOfServiceModalProps) {
  const [activeTab, setActiveTab] = useState<'cgu' | 'privacy' | 'antifraud'>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSectionId, setActiveSectionId] = useState<string>('art-1');

  if (!isOpen) return null;

  const scrollToSection = (id: string) => {
    setActiveSectionId(id);
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 animate-fade-in" id="terms-modal-overlay">
      <div 
        className="relative bg-white w-full max-w-4xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
        id="terms-modal-content"
      >
        {/* Header */}
        <div className="bg-slate-900 text-white p-5 sm:p-6 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 bg-indigo-600 rounded-2xl flex items-center justify-center text-white shadow-md shadow-indigo-900/40">
              <Scale className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-xl font-black tracking-tight text-white">
                  Conditions Générales d'Utilisation (CGU)
                </h2>
                <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-black uppercase px-2 py-0.5 rounded-full">
                  Version 2.4 (2026)
                </span>
              </div>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                Plateforme citoyenne & tiers de confiance de restitution sécurisée • République de Côte d'Ivoire & UEMOA
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition-all cursor-pointer"
            id="terms-modal-close-btn"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Tab Navigation & Search Bar */}
        <div className="bg-slate-50 border-b border-slate-200 px-5 py-3 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
            <button
              onClick={() => setActiveTab('cgu')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 cursor-pointer ${
                activeTab === 'cgu'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
              id="tab-cgu-btn"
            >
              <FileText className="w-4 h-4" />
              <span>Conditions Générales (CGU)</span>
            </button>
            <button
              onClick={() => setActiveTab('privacy')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 cursor-pointer ${
                activeTab === 'privacy'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
              id="tab-privacy-btn"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Protection Données (APDP-CI)</span>
            </button>
            <button
              onClick={() => setActiveTab('antifraud')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 cursor-pointer ${
                activeTab === 'antifraud'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
              id="tab-antifraud-btn"
            >
              <BadgeAlert className="w-4 h-4" />
              <span>Politique Anti-Fraude (Art. 385)</span>
            </button>
          </div>

          {/* Quick Search */}
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Rechercher un article..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8.5 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
        </div>

        {/* Modal Body with Sidebar and Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-7 flex flex-col md:flex-row gap-6">
          {/* Sommaire interactif (Desktop Sidebar) */}
          <div className="hidden md:block w-64 shrink-0 space-y-2 sticky top-0 self-start">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block px-2">
              Sommaire des articles
            </span>
            <div className="space-y-1 bg-slate-50 p-2 rounded-2xl border border-slate-200/80 text-xs">
              {activeTab === 'cgu' && (
                <>
                  <button
                    onClick={() => scrollToSection('art-1')}
                    className={`w-full text-left px-3 py-2 rounded-xl font-medium transition-all flex items-center justify-between cursor-pointer ${
                      activeSectionId === 'art-1' ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-slate-600 hover:bg-white'
                    }`}
                  >
                    <span>1. Préambule & Statut</span>
                    <ChevronRight className="w-3.5 h-3.5 opacity-50" />
                  </button>
                  <button
                    onClick={() => scrollToSection('art-2')}
                    className={`w-full text-left px-3 py-2 rounded-xl font-medium transition-all flex items-center justify-between cursor-pointer ${
                      activeSectionId === 'art-2' ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-slate-600 hover:bg-white'
                    }`}
                  >
                    <span>2. Dépôt & Rôle Inventeur</span>
                    <ChevronRight className="w-3.5 h-3.5 opacity-50" />
                  </button>
                  <button
                    onClick={() => scrollToSection('art-3')}
                    className={`w-full text-left px-3 py-2 rounded-xl font-medium transition-all flex items-center justify-between cursor-pointer ${
                      activeSectionId === 'art-3' ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-slate-600 hover:bg-white'
                    }`}
                  >
                    <span>3. Séquestre & Récompense</span>
                    <ChevronRight className="w-3.5 h-3.5 opacity-50" />
                  </button>
                  <button
                    onClick={() => scrollToSection('art-4')}
                    className={`w-full text-left px-3 py-2 rounded-xl font-medium transition-all flex items-center justify-between cursor-pointer ${
                      activeSectionId === 'art-4' ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-slate-600 hover:bg-white'
                    }`}
                  >
                    <span>4. Restitution au Commissariat</span>
                    <ChevronRight className="w-3.5 h-3.5 opacity-50" />
                  </button>
                  <button
                    onClick={() => scrollToSection('art-5')}
                    className={`w-full text-left px-3 py-2 rounded-xl font-medium transition-all flex items-center justify-between cursor-pointer ${
                      activeSectionId === 'art-5' ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-slate-600 hover:bg-white'
                    }`}
                  >
                    <span>5. QR Code de Décharge</span>
                    <ChevronRight className="w-3.5 h-3.5 opacity-50" />
                  </button>
                  <button
                    onClick={() => scrollToSection('art-6')}
                    className={`w-full text-left px-3 py-2 rounded-xl font-medium transition-all flex items-center justify-between cursor-pointer ${
                      activeSectionId === 'art-6' ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-slate-600 hover:bg-white'
                    }`}
                  >
                    <span>6. Fraudes & Sanctions</span>
                    <ChevronRight className="w-3.5 h-3.5 opacity-50" />
                  </button>
                </>
              )}

              {activeTab === 'privacy' && (
                <>
                  <button
                    onClick={() => scrollToSection('priv-1')}
                    className="w-full text-left px-3 py-2 rounded-xl font-medium text-slate-600 hover:bg-white"
                  >
                    1. Loi N° 2013-450 & APDP-CI
                  </button>
                  <button
                    onClick={() => scrollToSection('priv-2')}
                    className="w-full text-left px-3 py-2 rounded-xl font-medium text-slate-600 hover:bg-white"
                  >
                    2. Masquage cryptographique
                  </button>
                  <button
                    onClick={() => scrollToSection('priv-3')}
                    className="w-full text-left px-3 py-2 rounded-xl font-medium text-slate-600 hover:bg-white"
                  >
                    3. Suppression après clôture
                  </button>
                </>
              )}

              {activeTab === 'antifraud' && (
                <>
                  <button
                    onClick={() => scrollToSection('fraud-1')}
                    className="w-full text-left px-3 py-2 rounded-xl font-medium text-slate-600 hover:bg-white"
                  >
                    1. Rétention illicite (Art. 385)
                  </button>
                  <button
                    onClick={() => scrollToSection('fraud-2')}
                    className="w-full text-left px-3 py-2 rounded-xl font-medium text-slate-600 hover:bg-white"
                  >
                    2. Usurpation d'identité
                  </button>
                  <button
                    onClick={() => scrollToSection('fraud-3')}
                    className="w-full text-left px-3 py-2 rounded-xl font-medium text-slate-600 hover:bg-white"
                  >
                    3. Coopération judiciaire
                  </button>
                </>
              )}
            </div>

            {/* Quick Box Séquestre Highlights */}
            <div className="bg-indigo-900 text-white p-4 rounded-2xl space-y-2 text-xs">
              <div className="flex items-center gap-2 text-indigo-300 font-bold">
                <Lock className="w-4 h-4" />
                <span>Règle d'or du Séquestre</span>
              </div>
              <p className="text-[11px] text-indigo-200 leading-relaxed">
                Les fonds restent consignés jusqu'à ce que l'officier de police certifie la remise physique et que le QR Code soit validé.
              </p>
            </div>
          </div>

          {/* Core Content Area */}
          <div className="flex-1 space-y-8 text-slate-700 leading-relaxed text-xs sm:text-sm">
            {activeTab === 'cgu' && (
              <div className="space-y-8 animate-fade-in">
                {/* Visual Overview Callout */}
                <div className="p-4 bg-gradient-to-br from-indigo-50 via-white to-slate-50 border border-indigo-100 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 block">
                      Synthèse du Protocole Sécurisé KLATA
                    </span>
                    <p className="text-xs text-slate-600 font-medium">
                      Déclaration en ligne → Dépôt physique sous 48h en Commissariat → Consignation Séquestre → Restitution certifiée par l'Officier → Déblocage automatique des gains.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 bg-indigo-600 text-white px-3 py-2 rounded-xl text-xs font-black shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Tiers de Confiance</span>
                  </div>
                </div>

                {/* Article 1 */}
                <section id="art-1" className="space-y-3 scroll-mt-20">
                  <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200">
                    <div className="p-1.5 bg-indigo-100 text-indigo-700 rounded-lg">
                      <Scale className="w-4 h-4" />
                    </div>
                    <h3 className="text-base font-black text-slate-900 tracking-tight">
                      Article 1. Préambule, Objet & Qualité des Parties
                    </h3>
                  </div>
                  <p>
                    Les présentes <strong>Conditions Générales d'Utilisation (CGU)</strong> ont pour objet de définir les règles, droits et obligations encadrant l'utilisation de la plateforme <strong>KLATA</strong> (ci-après « la Plateforme »).
                  </p>
                  <p>
                    KLATA opère en qualité de <strong>tiers de confiance technologique et financier</strong> spécialisé dans la mise en relation sécurisée, la vérification d'authenticité et la restitution assistée par les forces de l'ordre des documents d'identification officiels (Cartes Nationales d'Identité, Passeports, Permis de Conduire, Cartes Grises, Diplômes d'État, etc.) égarés sur le territoire de la République de Côte d'Ivoire et de l'espace UEMOA.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                      <strong className="text-xs text-slate-900 block font-bold">1. L'Inventeur</strong>
                      <p className="text-[11px] text-slate-600">Le citoyen ayant trouvé la pièce et procédant à sa déclaration et son dépôt légal sous 48h.</p>
                    </div>
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                      <strong className="text-xs text-slate-900 block font-bold">2. Le Propriétaire</strong>
                      <p className="text-[11px] text-slate-600">Le titulaire légitime du document égaré procédant à la réclamation et à la consignation sous séquestre.</p>
                    </div>
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                      <strong className="text-xs text-slate-900 block font-bold">3. L'Officier de Police</strong>
                      <p className="text-[11px] text-slate-600">L'autorité publique assermentée qui constate l'échange physique et certifie la décharge officielle.</p>
                    </div>
                  </div>
                </section>

                {/* Article 2 */}
                <section id="art-2" className="space-y-3 scroll-mt-20">
                  <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200">
                    <div className="p-1.5 bg-indigo-100 text-indigo-700 rounded-lg">
                      <Clock className="w-4 h-4" />
                    </div>
                    <h3 className="text-base font-black text-slate-900 tracking-tight">
                      Article 2. Obligations de l'Inventeur & Dépôt sous 48h
                    </h3>
                  </div>
                  <p>
                    Tout utilisateur découvrant un document officiel appartenant à un tiers s'engage solennellement à :
                  </p>
                  <ul className="space-y-2 pl-4 list-disc text-slate-600 font-medium">
                    <li>
                      <strong>Déposer physiquement le document sous un délai maximal de 48 heures</strong> dans l'un des commissariats de police partenaires ou postes de gendarmerie agréés référencés sur l'application.
                    </li>
                    <li>
                      <strong>Ne réclamer aucune somme d'argent directe</strong>, compensation illicite ou transaction informelle en dehors du système de gratification sous séquestre prévu par KLATA.
                    </li>
                    <li>
                      Faire enregistrer la pièce par l'agent de service et conserver précieusement le <strong>Code de Dépôt Officiel</strong> remis par le commissariat.
                    </li>
                    <li>
                      Ne divulguer ni diffuser aucune photo intégrale ou donnée confidentielle sur les réseaux sociaux.
                    </li>
                  </ul>
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2.5 text-xs text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <p>
                      <strong>Avertissement légal :</strong> La rétention prolongée d'un document administratif appartenant à autrui sans dépôt aux autorités constitue une infraction de recel ou d'appropriation frauduleuse passible de poursuites pénales.
                    </p>
                  </div>
                </section>

                {/* Article 3 */}
                <section id="art-3" className="space-y-3 scroll-mt-20">
                  <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200">
                    <div className="p-1.5 bg-indigo-100 text-indigo-700 rounded-lg">
                      <Banknote className="w-4 h-4" />
                    </div>
                    <h3 className="text-base font-black text-slate-900 tracking-tight">
                      Article 3. Séquestre Financier & Grille des Récompenses
                    </h3>
                  </div>
                  <p>
                    Afin d'éliminer toute tentative d'extorsion et de garantir la solvabilité des transactions, KLATA applique un mécanisme strict de <strong>consignation sous séquestre électronique</strong> (Mobile Money & Cartes bancaires).
                  </p>
                  
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-800 block">
                      Répartition forfaitaire des montants consignés :
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="bg-white p-3.5 rounded-xl border border-emerald-200 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-emerald-800">90% — Gratification Inventeur</span>
                          <span className="text-xs font-black text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">Reversé net</span>
                        </div>
                        <p className="text-[11px] text-slate-600">
                          Versé immédiatement sur le compte Mobile Money de l'inventeur dès validation par QR code de décharge.
                        </p>
                      </div>
                      <div className="bg-white p-3.5 rounded-xl border border-indigo-200 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-indigo-900">10% — Frais KLATA</span>
                          <span className="text-xs font-black text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">Frais de service</span>
                        </div>
                        <p className="text-[11px] text-slate-600">
                          Couvre les frais d'infrastructure, de vérification d'identité, de sécurisation bancaire et d'assistance.
                        </p>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 font-medium">
                    <strong>Garantie de Remboursement :</strong> Si la pièce déclarée s'avère non conforme ou non déposée dans les délais, l'intégralité des fonds consignés est immédiatement recréditée au propriétaire sans pénalité.
                  </p>
                </section>

                {/* Article 4 */}
                <section id="art-4" className="space-y-3 scroll-mt-20">
                  <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200">
                    <div className="p-1.5 bg-indigo-100 text-indigo-700 rounded-lg">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <h3 className="text-base font-black text-slate-900 tracking-tight">
                      Article 4. Protocole de Restitution Physique au Commissariat
                    </h3>
                  </div>
                  <p>
                    La remise du document physique s'effectue exclusivement au guichet du commissariat partenaire où la pièce a été déposée :
                  </p>
                  <ol className="space-y-2 pl-4 list-decimal text-slate-600 font-medium">
                    <li>Le propriétaire se présente au guichet muni de son <strong>Code de Retrait Sécurisé</strong> reçu sur l'application.</li>
                    <li>L'officier de police consulte le terminal sécurisé du commissariat et compare le document physique avec les informations enregistrées.</li>
                    <li>L'officier remet la pièce en main propre au propriétaire légitime après vérification visuelle.</li>
                    <li>L'officier valide la transaction sur son écran et génère le <strong>QR Code officiel de décharge</strong>.</li>
                  </ol>
                </section>

                {/* Article 5 */}
                <section id="art-5" className="space-y-3 scroll-mt-20">
                  <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200">
                    <div className="p-1.5 bg-indigo-100 text-indigo-700 rounded-lg">
                      <QrCode className="w-4 h-4" />
                    </div>
                    <h3 className="text-base font-black text-slate-900 tracking-tight">
                      Article 5. QR Code de Décharge & Clôture Définitive
                    </h3>
                  </div>
                  <p>
                    Le scan optique ou la saisie du jeton alphanumérique du <strong>QR Code de Décharge</strong> émis par le terminal de l'officier constitue la <strong>preuve cryptographique irrévocable de la remise matérielle</strong>.
                  </p>
                  <p>
                    Ce scan déclenche de manière automatisée l'ordre de virement irréversible des 90% vers l'inventeur et clôture définitivement le dossier sur la plateforme.
                  </p>
                </section>

                {/* Article 6 */}
                <section id="art-6" className="space-y-3 scroll-mt-20">
                  <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200">
                    <div className="p-1.5 bg-indigo-100 text-indigo-700 rounded-lg">
                      <BadgeAlert className="w-4 h-4" />
                    </div>
                    <h3 className="text-base font-black text-slate-900 tracking-tight">
                      Article 6. Déclarations Frauduleuses, Sanctions & Loi Applicable
                    </h3>
                  </div>
                  <p>
                    Toute tentative d'usurpation d'identité, de fausse déclaration de perte ou de falsification de document entraîne le bannissement immédiat du compte et la transmission systématique des journaux de connexion (adresses IP, numéros de téléphone, enregistrements) aux services de la Police Judiciaire et de la Plateforme de Lutte Contre la Cybercriminalité (PLCC).
                  </p>
                  <p className="text-xs text-slate-500">
                    Les présentes CGU sont régies par le droit ivoirien et les actes uniformes de l'OHADA. Tout différend non résolu à l'amiable sera soumis à la juridiction compétente du Tribunal d'Abidjan.
                  </p>
                </section>
              </div>
            )}

            {activeTab === 'privacy' && (
              <div className="space-y-6 animate-fade-in">
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-3">
                  <ShieldCheck className="w-8 h-8 text-emerald-600 shrink-0" />
                  <div>
                    <strong className="text-xs font-black text-emerald-950 uppercase block">
                      Conformité Protection des Données Personnelles
                    </strong>
                    <span className="text-[11px] text-emerald-800 font-medium">
                      Conforme à la Loi N° 2013-450 relative à la protection des données à caractère personnel en Côte d'Ivoire (ARTCI / APDP-CI).
                    </span>
                  </div>
                </div>

                <section id="priv-1" className="space-y-3">
                  <h3 className="text-base font-black text-slate-900 tracking-tight">
                    1. Masquage cryptographique et floutage automatique
                  </h3>
                  <p>
                    Pour prévenir toute usurpation d'identité, les numéros complets des pièces d'identité (numéro CNI, numéro de passeport, date de naissance complète) ne sont <strong>jamais affichés publiquement</strong> sur l'application. Seules les 4 dernières lettres ou chiffres sont rendus visibles sous forme masquée (ex: <code>CI 00****92</code>).
                  </p>
                </section>

                <section id="priv-2" className="space-y-3">
                  <h3 className="text-base font-black text-slate-900 tracking-tight">
                    2. Traitement et stockage des données
                  </h3>
                  <p>
                    Les données collectées (nom, prénoms, contact téléphonique vérifié par OTP) sont exclusivement utilisées pour la mise en relation et la gestion du séquestre. Elles ne sont jamais cédées, vendues ou louées à des tiers à des fins publicitaires.
                  </p>
                </section>

                <section id="priv-3" className="space-y-3">
                  <h3 className="text-base font-black text-slate-900 tracking-tight">
                    3. Droit d'accès et purge après clôture
                  </h3>
                  <p>
                    Dès lors qu'une restitution est certifiée et clôturée, les informations d'identification détaillées sont archivées dans un coffre-fort chiffré pendant la durée légale requise avant purge définitive.
                  </p>
                </section>
              </div>
            )}

            {activeTab === 'antifraud' && (
              <div className="space-y-6 animate-fade-in">
                <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-center gap-3">
                  <AlertTriangle className="w-8 h-8 text-rose-600 shrink-0" />
                  <div>
                    <strong className="text-xs font-black text-rose-950 uppercase block">
                      Tolérance Zéro contre la Fraude et l'Extorsion
                    </strong>
                    <span className="text-[11px] text-rose-800 font-medium">
                      Dispositions du Code Pénal (Art. 385 et suivants) relatives au recel et à l'escroquerie.
                    </span>
                  </div>
                </div>

                <section id="fraud-1" className="space-y-3">
                  <h3 className="text-base font-black text-slate-900 tracking-tight">
                    1. Interdiction des rançons et contacts directs non autorisés
                  </h3>
                  <p>
                    Toute tentative de la part d'un inventeur d'exiger une rançon ou de fixer un rendez-vous isolé en dehors d'un commissariat constitue une violation flagrante des CGU entraînant la radiation immédiate et le signalement aux autorités de police.
                  </p>
                </section>

                <section id="fraud-2" className="space-y-3">
                  <h3 className="text-base font-black text-slate-900 tracking-tight">
                    2. Réclamations frauduleuses et faux propriétaires
                  </h3>
                  <p>
                    La présentation d'un faux code de retrait ou la tentative de récupération d'un document ne vous appartenant pas constitue une tentative d'escroquerie constatée en flagrant délit au commissariat.
                  </p>
                </section>

                <section id="fraud-3" className="space-y-3">
                  <h3 className="text-base font-black text-slate-900 tracking-tight">
                    3. Traçabilité judiciaire complète
                  </h3>
                  <p>
                    Chaque action sur la plateforme (dépôt, validation OTP, tentative de scan) est horodatée et archivée sur des registres infalsifiables mis à la disposition des enquêteurs judiciaires en cas de réquisition officielle.
                  </p>
                </section>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="bg-slate-50 border-t border-slate-200 px-5 py-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>En utilisant KLATA, vous acceptez l'intégralité de ces conditions.</span>
          </div>

          <button
            onClick={() => {
              localStorage.setItem('klata_cgu_accepted', 'true');
              localStorage.setItem('klata_cgu_accepted_date', new Date().toISOString());
              onClose();
            }}
            className="w-full sm:w-auto px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs tracking-wide transition-all shadow-sm cursor-pointer"
            id="terms-modal-accept-btn"
          >
            J'ai compris et j'accepte
          </button>
        </div>
      </div>
    </div>
  );
}
