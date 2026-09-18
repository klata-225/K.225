import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Demande } from '../types';
import { DOCUMENT_CONFIGS } from '../data';
import { AlertCircle, Check, ArrowRight } from 'lucide-react';
import Button from './ui/Button';
import { Field, inputClass } from './declaration/formKit';
import QrScanner from './commissariat/QrScanner';

// Props pour AgentValidationPanel
interface AgentValidationPanelProps {
  /** Code pré-rempli depuis le registre */
  prefillCode?: string;
  onRestituted?: (restitutionData: { docName: string; dateRestitution: string; code: string }) => void;
  demandes?: Demande[];
  setDemandes?: React.Dispatch<React.SetStateAction<Demande[]>>;
}

/** Nom et prénoms tels qu'ils figurent sur la pièce, avec repli sur le nom complet. */
function identityOf(demande?: Demande, fallbackName = '') {
  const fullName = demande?.ownerName || fallbackName;
  const parts = fullName.trim().split(/\s+/);
  return {
    nom: demande?.ownerLastName || parts[0] || '—',
    prenoms: demande?.ownerFirstName || parts.slice(1).join(' ') || '—',
    birthDate: demande?.ownerBirthDate,
    birthPlace: demande?.ownerBirthPlace,
    docNumber: demande?.docNumber,
  };
}

// 3. Sous-composant QRCodeReveal avec animation d'entrée soignée
interface QRCodeRevealProps {
  qrCodeToken: string;
  qrCodeUrl: string;
  onScanConfirmed: () => void;
}

export function QRCodeReveal({ qrCodeToken, qrCodeUrl, onScanConfirmed }: QRCodeRevealProps) {
  const [isSimulatingScan, setIsSimulatingScan] = useState(false);
  // Le QR vient d'un service externe : sans réseau, on bascule sur le code à saisir
  const [qrLoaded, setQrLoaded] = useState(false);
  const [qrUnavailable, setQrUnavailable] = useState(false);

  useEffect(() => {
    if (qrLoaded) return;
    const timer = setTimeout(() => setQrUnavailable(true), 6000);
    return () => clearTimeout(timer);
  }, [qrLoaded]);

  const handleSimulateScan = () => {
    setIsSimulatingScan(true);
    setTimeout(() => {
      setIsSimulatingScan(false);
      onScanConfirmed();
    }, 2000);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="text-center"
    >
      {qrUnavailable ? (
        <div className="p-6 bg-slate-50 border border-slate-200 rounded-2xl">
          <p className="text-sm text-slate-600">QR code indisponible. Dictez ce code au citoyen :</p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-[0.15em] text-slate-900 select-all break-all">{qrCodeToken}</p>
        </div>
      ) : (
        <>
          <div className="inline-block p-4 bg-white border border-slate-200 rounded-2xl">
            <img
              src={qrCodeUrl}
              alt="QR code de décharge"
              onLoad={() => setQrLoaded(true)}
              onError={() => setQrUnavailable(true)}
              className="w-40 h-40 sm:w-48 sm:h-48 object-contain"
              referrerPolicy="no-referrer"
            />
          </div>
          <p className="mt-3 text-sm text-slate-600">Le citoyen scanne ce code pour signer la décharge.</p>
          <p className="mt-1 font-mono text-xs text-slate-400 select-all">{qrCodeToken}</p>
        </>
      )}

      <Button variant="success" size="lg" className="mt-5 w-full" onClick={handleSimulateScan} disabled={isSimulatingScan}>
        {isSimulatingScan ? (
          <>
            <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" aria-hidden="true" />
            Signature en cours…
          </>
        ) : (
          <>
            <Check className="w-5 h-5" aria-hidden="true" />
            Confirmer la remise
          </>
        )}
      </Button>
    </motion.div>
  );
}

// 4. Composant Principal AgentValidationPanel
export default function AgentValidationPanel({ prefillCode = '', onRestituted, demandes = [], setDemandes }: AgentValidationPanelProps) {
  const [codeToValidate, setCodeToValidate] = useState(prefillCode);

  useEffect(() => {
    if (prefillCode) setCodeToValidate(prefillCode);
  }, [prefillCode]);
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
            dateRestitution: data.date_restitution || new Date().toLocaleString('fr-FR'),
            code: codeToValidate.trim().toUpperCase()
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
          dateRestitution: new Date().toLocaleString('fr-FR'),
          code: codeToValidate.trim().toUpperCase()
        });
      }
    }
  };

  // Ce qui est inscrit sur la pièce retrouvée
  const identity = identityOf(activeReclamation?.demandeRef, activeReclamation?.proprietaire);

  const handleReset = () => {
    setCodeToValidate('');
    setError(null);
    setActiveReclamation(null);
    setQrCodeData(null);
  };

  return (
    <div className="max-w-xl bg-white border border-slate-200 rounded-3xl p-5 sm:p-8 text-left">
      <AnimatePresence mode="wait">
        {!qrCodeData ? (
          <motion.form key="code" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onSubmit={handleVerifyCode} noValidate>
            <p className="text-slate-700">Demandez sa pièce d'identité au citoyen, puis saisissez son code.</p>

            {error && (
              <p className="mt-5 flex items-start gap-2.5 p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-sm" role="alert">
                <AlertCircle className="w-5 h-5 shrink-0 text-rose-600" aria-hidden="true" />
                {error}
              </p>
            )}

            <div className="mt-5">
              <Field id="guichet-code" label="Code présenté" required>
                <input
                  id="guichet-code"
                  value={codeToValidate}
                  onChange={(e) => {
                    setCodeToValidate(e.target.value);
                    setError(null);
                  }}
                  placeholder="884129"
                  autoComplete="off"
                  className={`${inputClass(!!error)} h-16 text-center font-mono text-2xl tracking-[0.25em] uppercase`}
                />
              </Field>
            </div>

            <div className="mt-4">
              <QrScanner
                onScanned={code => {
                  setCodeToValidate(code);
                  setError(null);
                }}
              />
            </div>

            <Button type="submit" size="lg" className="mt-3 w-full" disabled={isLoading}>
              {isLoading ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" aria-hidden="true" />
                  Vérification…
                </>
              ) : (
                <>
                  Vérifier le code
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              )}
            </Button>
          </motion.form>
        ) : (
          <motion.div key="qr" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="p-4 sm:p-5 bg-emerald-50 border border-emerald-200 rounded-2xl">
              <p className="text-sm text-emerald-800">Dossier trouvé</p>
              <p className="mt-0.5 text-lg font-semibold text-slate-900 leading-snug">
                {activeReclamation?.document || 'Pièce administrative'}
              </p>

              {/* Ce qui est inscrit sur la pièce : à comparer avec la personne au guichet */}
              <dl className="mt-4 pt-4 border-t border-emerald-200/70 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <dt className="text-xs text-slate-500">Nom</dt>
                  <dd className="text-base font-semibold text-slate-900 uppercase">{identity.nom}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Prénoms</dt>
                  <dd className="text-base font-semibold text-slate-900">{identity.prenoms}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Lieu de naissance</dt>
                  <dd className="text-base font-medium text-slate-900">{identity.birthPlace || 'Non communiqué'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Date de naissance</dt>
                  <dd className="text-base font-medium text-slate-900">{identity.birthDate || 'Non communiquée'}</dd>
                </div>
                {identity.docNumber && (
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-slate-500">Numéro de la pièce</dt>
                    <dd className="font-mono text-base font-medium text-slate-900">{identity.docNumber}</dd>
                  </div>
                )}
              </dl>

              <p className="mt-4 text-sm text-slate-600">
                Vérifiez ces informations avec la personne qui se présente avant de remettre la pièce.
              </p>
            </div>

            <div className="mt-6">
              <QRCodeReveal qrCodeToken={qrCodeData.token} qrCodeUrl={qrCodeData.url} onScanConfirmed={handleConfirmScan} />
            </div>

            <button
              type="button"
              onClick={handleReset}
              className="mt-4 w-full min-h-11 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Annuler
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
