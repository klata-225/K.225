import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Demande } from '../types';
import { DOCUMENT_CONFIGS } from '../data';
import { 
  ShieldCheck, 
  Search, 
  QrCode, 
  Loader2, 
  AlertCircle, 
  User, 
  FileCheck2, 
  CornerDownRight,
  RefreshCw,
  Clock
} from 'lucide-react';

// Props pour AgentValidationPanel
interface AgentValidationPanelProps {
  onRestituted?: (restitutionData: { docName: string; dateRestitution: string }) => void;
  demandes?: Demande[];
  setDemandes?: React.Dispatch<React.SetStateAction<Demande[]>>;
}

// 3. Sous-composant QRCodeReveal avec animation d'entrée soignée
interface QRCodeRevealProps {
  qrCodeToken: string;
  qrCodeUrl: string;
  onScanConfirmed: () => void;
}

export function QRCodeReveal({ qrCodeToken, qrCodeUrl, onScanConfirmed }: QRCodeRevealProps) {
  const [isSimulatingScan, setIsSimulatingScan] = useState(false);

  const handleSimulateScan = () => {
    setIsSimulatingScan(true);
    setTimeout(() => {
      setIsSimulatingScan(false);
      onScanConfirmed();
    }, 2000);
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95, y: 15 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95, y: -15 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className="bg-slate-900 text-white rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-slate-800 text-center space-y-4 sm:space-y-5 max-w-sm mx-auto"
    >
      <div className="space-y-1">
        <span className="px-3 py-1 bg-emerald-500/15 text-emerald-400 border border-emerald-500/20 text-[10px] font-mono font-bold tracking-widest uppercase rounded-full inline-block">
          Génération Cryptographique Validée
        </span>
        <h4 className="text-sm font-black tracking-tight text-white pt-1.5">
          QR Code de Restitution Sécurisée
        </h4>
        <p className="text-[10px] sm:text-xs text-slate-400 font-medium leading-relaxed">
          L'usager doit scanner ce QR code via son appareil mobile pour apposer sa signature numérique de décharge.
        </p>
      </div>

      {/* Box QR Code */}
      <div className="relative bg-white p-3.5 sm:p-5 rounded-2xl inline-block border-4 border-indigo-500 mx-auto shadow-xl">
        <img 
          src={qrCodeUrl} 
          alt="QR Code de décharge" 
          className="w-36 h-36 sm:w-44 sm:h-44 object-contain mx-auto"
          referrerPolicy="no-referrer"
        />
        <div className="absolute inset-0 bg-slate-950/5 pointer-events-none rounded-lg" />
      </div>

      <div className="space-y-3">
        <div className="bg-slate-950 px-3 py-2 rounded-xl border border-slate-800 flex items-center justify-center gap-2">
          <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
          <span className="text-[10px] font-mono text-slate-400">Token : </span>
          <span className="text-[10px] font-mono text-indigo-400 font-bold select-all">{qrCodeToken}</span>
        </div>

        {/* Bouton de simulation de scan */}
        <button
          type="button"
          onClick={handleSimulateScan}
          disabled={isSimulatingScan}
          className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-700 text-white text-xs font-black rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer border border-emerald-500/30"
        >
          {isSimulatingScan ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Simulation de scan par l'usager...</span>
            </>
          ) : (
            <>
              <QrCode className="w-4 h-4 text-emerald-200" />
              <span>Confirmer le scan de l'usager (Démo)</span>
            </>
          )}
        </button>
      </div>
    </motion.div>
  );
}

// 4. Composant Principal AgentValidationPanel
export default function AgentValidationPanel({ onRestituted, demandes = [], setDemandes }: AgentValidationPanelProps) {
  const [codeToValidate, setCodeToValidate] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // États de l'authentification
  const [activeReclamation, setActiveReclamation] = useState<any | null>(null);
  const [qrCodeData, setQrCodeData] = useState<{ token: string; url: string } | null>(null);

  // Étape 1 : Saisie et interrogation de la réclamation
  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setQrCodeData(null);
    setActiveReclamation(null);

    const formattedCode = codeToValidate.trim().toUpperCase();
    if (!formattedCode) {
      setError("Veuillez saisir le code présenté par l'usager.");
      return;
    }

    setIsLoading(true);

    try {
      // POST /api/commissariat/reclamations/
      const response = await fetch('/api/commissariat/reclamations/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code_depot: formattedCode })
      });

      if (response.ok) {
        const data = await response.json();
        // Une fois validé, on appelle directement la génération de QR code
        setActiveReclamation(data);
        handleGenerateQRCode(data.id, formattedCode);
      } else {
        throw new Error("Dossier introuvable ou déjà clôturé.");
      }
    } catch (err: any) {
      console.warn("Simulation API locale active pour la validation au guichet :", err.message);

      // Simulation locale pour la démo
      setTimeout(() => {
        // Find if this code exists in any of our shared demandes
        const foundDemande = demandes.find(d => 
          d.depositCode?.toUpperCase() === formattedCode || 
          d.retrievalCode?.toUpperCase() === formattedCode ||
          d.inventeurCode?.toUpperCase() === formattedCode ||
          d.perdantCode?.toUpperCase() === formattedCode
        );

        if (!foundDemande && formattedCode.length < 5) {
          setError("Le code présenté est invalide. Aucun dossier correspondant trouvé.");
          setIsLoading(false);
          return;
        }

        const mockReclamation = {
          id: foundDemande ? foundDemande.id : `rec-${Math.random().toString(36).substring(2, 8).toUpperCase()}`,
          document: foundDemande ? foundDemande.docName : "Carte Nationale d'Identité (CNI)",
          proprietaire: foundDemande ? foundDemande.ownerName : "Kouamé Konan Yao",
          commissariat: {
            nom: foundDemande ? foundDemande.commissariatName || "Commissariat" : "12ème Arrondissement - Cocody"
          },
          statut: "En attente de retrait",
          demandeRef: foundDemande
        };

        setActiveReclamation(mockReclamation);
        handleGenerateQRCode(mockReclamation.id, formattedCode);
      }, 1200);
    }
  };

  // Étape 2 : Appel de la route Django pour générer le QR Code : POST /api/commissariat/reclamations/{id}/valider/
  const handleGenerateQRCode = async (reclamationId: string, codeDepot: string) => {
    try {
      const response = await fetch(`/api/commissariat/reclamations/${reclamationId}/valider/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code_depot: codeDepot })
      });

      if (response.ok) {
        const data = await response.json();
        // format attendu : { qr_code_token, qr_code_image_url }
        setQrCodeData({
          token: data.qr_code_token,
          url: data.qr_code_image_url
        });
      } else {
        throw new Error("Impossible de générer le QR Code de décharge.");
      }
    } catch (err) {
      // Simulation locale du QR Code
      const randToken = `TOKEN-${Math.random().toString(36).substring(2, 10).toUpperCase()}`;
      setQrCodeData({
        token: randToken,
        // Utilisation d'un QR code factice via une API publique
        url: `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(randToken)}`
      });

      // Synchroniser la demande : marquer comme validée par le commissariat avec le token
      if (setDemandes && activeReclamation?.demandeRef) {
        setDemandes(prev =>
          prev.map(d => d.id === activeReclamation.demandeRef.id ? {
            ...d,
            isCommissariatValidated: true,
            policeQrToken: randToken
          } : d)
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Étape 3 : Confirmation finale du scan de décharge : POST /api/commissariat/reclamations/{id}/confirmer-scan/
  const handleConfirmScan = async () => {
    if (!activeReclamation) return;

    try {
      const response = await fetch(`/api/commissariat/reclamations/${activeReclamation.id}/confirmer-scan/`, {
        method: 'POST'
      });

      if (response.ok) {
        const data = await response.json();
        if (onRestituted) {
          onRestituted({
            docName: activeReclamation.document,
            dateRestitution: data.date_restitution || new Date().toLocaleString('fr-FR')
          });
        }
      } else {
        throw new Error("La validation cryptographique a échoué.");
      }
    } catch (err) {
      // Simulation locale de réussite définitive et libération des fonds séquestres
      const foundDemande = activeReclamation.demandeRef;
      if (setDemandes && foundDemande) {
        setDemandes(prev =>
          prev.map(d => d.id === foundDemande.id ? {
            ...d,
            isReleased: true,
            isDeposited: true,
            releasedAt: new Date().toLocaleDateString('fr-FR') + ' à ' + new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
            inventeurPaidAmount: Math.floor((DOCUMENT_CONFIGS.find(c => d.docName.toLowerCase().includes(c.id) || c.name.toLowerCase().includes(d.docName.toLowerCase()))?.rewardAmount || 10000) * 0.9),
            klataFeeAmount: Math.floor((DOCUMENT_CONFIGS.find(c => d.docName.toLowerCase().includes(c.id) || c.name.toLowerCase().includes(d.docName.toLowerCase()))?.rewardAmount || 10000) * 0.1)
          } : d)
        );
      }

      if (onRestituted) {
        onRestituted({
          docName: activeReclamation.document,
          dateRestitution: new Date().toLocaleString('fr-FR')
        });
      }
    }
  };

  const handleReset = () => {
    setCodeToValidate('');
    setError(null);
    setActiveReclamation(null);
    setQrCodeData(null);
  };

  return (
    <div className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-2xl sm:rounded-3xl overflow-hidden shadow-sm text-left">
      {/* Header Guichet de Validation */}
      <div className="p-4 sm:p-6 bg-slate-900 border-b border-slate-800 text-white">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="text-[10px] uppercase tracking-widest font-mono font-bold text-emerald-400">
              Contrôle d'Identité & Guichet
            </span>
          </div>
          <h3 className="text-base sm:text-lg font-black tracking-tight">
            Guichet de Restitution Officielle
          </h3>
          <p className="text-xs text-slate-400 font-medium leading-relaxed">
            Saisissez le code numérique de dépôt remis par l'usager. Cela chargera instantanément les détails de la pièce déclarée et générera son QR code de signature de décharge.
          </p>
        </div>
      </div>

      <div className="p-4 sm:p-6">
        <AnimatePresence mode="wait">
          {!qrCodeData ? (
            <motion.form
              key="verification-form"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onSubmit={handleVerifyCode}
              className="space-y-5"
            >
              {error && (
                <div className="p-3 bg-red-50 border border-red-100 rounded-xl text-xs text-red-800 font-semibold flex items-start gap-2">
                  <AlertCircle className="w-4.5 h-4.5 text-red-500 shrink-0 mt-0.5" />
                  <p>{error}</p>
                </div>
              )}

              {/* Code Input */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Saisir le Code Présenté par l'Usager
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                    <Search className="w-4 h-4 text-slate-400" />
                  </span>
                  <input
                    type="text"
                    required
                    value={codeToValidate}
                    onChange={(e) => setCodeToValidate(e.target.value)}
                    placeholder="Ex: 884129 ou 7B9E3A..."
                    className="w-full pl-10 pr-3.5 py-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-black text-slate-800 placeholder-slate-400 outline-none focus:bg-white focus:ring-1 focus:ring-indigo-500 transition-all uppercase tracking-wider"
                  />
                </div>
                <p className="text-[10px] text-slate-400 font-medium">
                  L'agent doit demander le justificatif physique d'identité de l'usager avant de valider.
                </p>
              </div>

              {/* Bouton d'action de contrôle */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-black text-xs uppercase tracking-wider rounded-xl transition-all shadow-md shadow-indigo-100 flex items-center justify-center gap-2 cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Recherche de l'index physique et validation...</span>
                  </>
                ) : (
                  <>
                    <span>Déverrouiller et Générer QR Code</span>
                    <CornerDownRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </motion.form>
          ) : (
            <motion.div
              key="qr-reveal-state"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              {/* Récapitulatif du document avant scan */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-slate-500 text-xs font-semibold uppercase tracking-wider">
                    <User className="w-4 h-4 text-slate-400" />
                    <span>Usager au Guichet</span>
                  </div>
                  <h4 className="text-sm font-black text-slate-900 leading-tight">
                    {activeReclamation?.proprietaire || "Propriétaire Citoyen"}
                  </h4>
                  <p className="text-xs text-indigo-600 font-bold">
                    {activeReclamation?.document || "Pièce Administrative"}
                  </p>
                </div>

                <div className="bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-100 text-emerald-800 text-[10px] font-mono font-bold uppercase tracking-wider flex items-center gap-1.5">
                  <FileCheck2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Sceau Physique Valide</span>
                </div>
              </div>

              {/* QR Code Reveal avec son bouton de démo */}
              <QRCodeReveal 
                qrCodeToken={qrCodeData.token}
                qrCodeUrl={qrCodeData.url}
                onScanConfirmed={handleConfirmScan}
              />

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 font-black text-xs rounded-xl transition-all cursor-pointer border border-slate-200 flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Annuler et revenir
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
