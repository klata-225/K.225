import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AlertCircle, Check, ArrowRight, Hourglass } from 'lucide-react';
import Button from './ui/Button';
import { Field, inputClass } from './declaration/formKit';
import SignatureQr from './commissariat/SignatureQr';
import { commissariat } from '../api/klata';
import { ApiReclamationGuichet } from '../api/types';
import { dateFr } from '../api/conversion';
import CodeScanner, { scannerDisponible } from './ui/CodeScanner';

interface AgentValidationPanelProps {
  /** Code pré-rempli (reprise d'une restitution) */
  prefillCode?: string;
  onRestituted?: (restitutionData: { docName: string; dateRestitution: string; code: string }) => void;
}

/** Délai entre deux vérifications de la signature du propriétaire */
const POLL_MS = 3000;

/** « ret 118902 », « RET118902 », « 118902 » -> « RET-118902 » */
const normalize = (value: string) => {
  const clean = value.toUpperCase().replace(/[\s-]/g, '');
  return /^RET\d+$/.test(clean) ? `RET-${clean.slice(3)}` : /^\d+$/.test(clean) ? `RET-${clean}` : clean;
};

/** Adresse ouverte par le téléphone du propriétaire quand il scanne le QR : il y signe la décharge. */
const dechargeUrl = (token: string) => `${window.location.origin}/?decharge=${encodeURIComponent(token)}`;

const errorText = (error: unknown) => (error instanceof Error ? error.message : 'Une erreur est survenue.');

/** Nom de famille puis prénoms, tels qu'écrits sur la pièce. */
const splitName = (fullName: string) => {
  const parts = fullName.trim().split(/\s+/);
  return { nom: parts[0] || '—', prenoms: parts.slice(1).join(' ') || '—' };
};

interface QRCodeRevealProps {
  qrCodeToken: string;
  signed: boolean;
  confirming: boolean;
  /** Secondes restantes avant l'expiration du code (null : inconnu) */
  secondsLeft: number | null;
  regenerating: boolean;
  onRegenerate: () => void;
  onScanConfirmed: () => void;
}

const mmss = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export function QRCodeReveal({
  qrCodeToken,
  signed,
  confirming,
  secondsLeft,
  regenerating,
  onRegenerate,
  onScanConfirmed,
}: QRCodeRevealProps) {
  const expired = !signed && secondsLeft !== null && secondsLeft <= 0;

  if (expired) {
    return (
      <div className="text-center p-5 bg-amber-50 border border-amber-200 rounded-2xl space-y-3" role="alert">
        <p className="font-semibold text-amber-900">Le code de décharge a expiré</p>
        <p className="text-sm text-amber-900/80">Le propriétaire ne l'a pas scanné à temps. Générez-en un nouveau.</p>
        <Button size="lg" className="w-full" onClick={onRegenerate} disabled={regenerating}>
          {regenerating ? 'Génération…' : 'Générer un nouveau code'}
        </Button>
      </div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="text-center">
      <SignatureQr
        token={dechargeUrl(qrCodeToken)}
        caption="Le propriétaire scanne ce code avec son téléphone, connecté à son compte KLATA, pour signer la décharge."
      />

      <p
        className={`mt-5 flex items-center justify-center gap-2 text-sm font-medium ${signed ? 'text-emerald-700' : 'text-slate-600'}`}
        role="status"
        aria-live="polite"
      >
        {signed ? (
          <>
            <Check className="w-4 h-4" aria-hidden="true" />
            Décharge signée par le propriétaire
          </>
        ) : (
          <>
            <Hourglass className="w-4 h-4 animate-pulse" aria-hidden="true" />
            En attente de la signature…{secondsLeft !== null && ` (expire dans ${mmss(secondsLeft)})`}
          </>
        )}
      </p>

      <Button variant="success" size="lg" className="mt-4 w-full" onClick={onScanConfirmed} disabled={!signed || confirming}>
        {confirming ? (
          <>
            <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" aria-hidden="true" />
            Enregistrement…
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

export default function AgentValidationPanel({ prefillCode = '', onRestituted }: AgentValidationPanelProps) {
  const [codeToValidate, setCodeToValidate] = useState(prefillCode);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Étape 2 : identité ; étape 3 : décharge
  const [reclamation, setReclamation] = useState<ApiReclamationGuichet | null>(null);
  const [ownerIdNumber, setOwnerIdNumber] = useState('');
  const [identityChecked, setIdentityChecked] = useState(false);
  const [qrToken, setQrToken] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [signed, setSigned] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [scanning, setScanning] = useState(false);
  // Pièce non conforme : confirmation, puis dossier annulé
  const [nonConforme, setNonConforme] = useState<'non' | 'confirmer' | 'fait'>('non');
  const [remarque, setRemarque] = useState('');

  useEffect(() => {
    if (prefillCode) setCodeToValidate(prefillCode);
  }, [prefillCode]);

  const secondsLeft = expiresAt === null ? null : Math.max(0, Math.round((expiresAt - now) / 1000));
  const expired = secondsLeft === 0 && !signed;

  // Compte à rebours de la validité du code
  useEffect(() => {
    if (!qrToken || signed) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [qrToken, signed]);

  // Tant que le QR est valide, on vérifie si le propriétaire a signé
  useEffect(() => {
    if (!qrToken || !reclamation || signed || expired) return;
    const timer = setInterval(async () => {
      try {
        const etat = await commissariat.statutRestitution(reclamation.id);
        if (etat.decharge_signee) setSigned(true);
      } catch {
        // Réseau instable : on réessaie au prochain passage
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [qrToken, reclamation, signed, expired]);

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const code = normalize(codeToValidate);
    if (!code) {
      setError("Saisissez le code de retrait présenté par le propriétaire.");
      return;
    }
    setIsLoading(true);
    try {
      setReclamation(await commissariat.ouvrirRestitution(code));
      setOwnerIdNumber('');
      setIdentityChecked(false);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleValidate = async () => {
    if (!reclamation) return;
    if (!ownerIdNumber.trim()) {
      setError("Relevez le numéro de la pièce d'identité présentée.");
      document.getElementById('guichet-owner-id')?.focus();
      return;
    }
    if (!identityChecked) {
      setError("Confirmez avoir comparé la pièce d'identité avec le dossier.");
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const reponse = await commissariat.validerRestitution(reclamation.id, ownerIdNumber.trim());
      setQrToken(reponse.qr_code_token);
      setExpiresAt(new Date(reponse.expire_le).getTime());
      setNow(Date.now());
      setSigned(false);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirmScan = async () => {
    if (!reclamation) return;
    setConfirming(true);
    setError(null);
    try {
      const reponse = await commissariat.confirmerRestitution(reclamation.id);
      onRestituted?.({
        docName: reclamation.dossier.document.type_document,
        dateRestitution: new Date(reponse.date_restitution).toLocaleString('fr-FR'),
        code: normalize(codeToValidate),
      });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setConfirming(false);
    }
  };

  const handleNonConforme = async () => {
    if (!reclamation) return;
    setIsLoading(true);
    setError(null);
    try {
      await commissariat.declarerNonConforme(reclamation.id, remarque.trim());
      setNonConforme('fait');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleReset = () => {
    setNonConforme('non');
    setRemarque('');
    setCodeToValidate('');
    setError(null);
    setReclamation(null);
    setQrToken(null);
    setExpiresAt(null);
    setSigned(false);
  };

  const proprietaire = reclamation?.dossier.proprietaire;
  const identity = splitName(proprietaire?.nom || reclamation?.dossier.document.nom_sur_document || '');

  const errorBox = error && (
    <p className="mt-5 flex items-start gap-2.5 p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-sm" role="alert">
      <AlertCircle className="w-5 h-5 shrink-0 text-rose-600" aria-hidden="true" />
      {error}
    </p>
  );

  return (
    <div className="max-w-xl bg-white border border-slate-200 rounded-3xl p-5 sm:p-8 text-left">
      <AnimatePresence mode="wait">
        {!reclamation ? (
          <motion.form key="code" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onSubmit={handleVerifyCode} noValidate>
            <p className="text-slate-700">Demandez sa pièce d'identité au propriétaire, puis saisissez son code de retrait.</p>

            {errorBox}

            <div className="mt-5">
              <Field id="guichet-code" label="Code de retrait" required>
                <input
                  id="guichet-code"
                  value={codeToValidate}
                  onChange={e => {
                    setCodeToValidate(e.target.value);
                    setError(null);
                  }}
                  placeholder="RET-000000"
                  autoComplete="off"
                  className={`${inputClass(!!error)} h-16 text-center font-mono text-2xl tracking-[0.12em] uppercase`}
                />
              </Field>
            </div>

            {scannerDisponible() && (
              <Button variant="secondary" size="lg" className="mt-4 w-full" onClick={() => setScanning(true)}>
                Scanner le QR code du propriétaire
              </Button>
            )}

            <Button type="submit" size="lg" className="mt-6 w-full" disabled={isLoading}>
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
        ) : nonConforme === 'fait' ? (
          <motion.div key="annule" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="p-5 bg-amber-50 border border-amber-200 rounded-2xl">
              <p className="text-lg font-semibold text-slate-900">Dossier annulé</p>
              <p className="mt-2 text-slate-700">
                Gardez la pièce au poste : l'équipe KLATA vous contactera. Le propriétaire et la personne qui l'a déposée
                sont prévenus.
              </p>
            </div>
            <Button size="lg" className="mt-6 w-full" onClick={handleReset}>
              Terminé
            </Button>
          </motion.div>
        ) : nonConforme === 'confirmer' ? (
          <motion.div key="confirmer" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <p className="text-lg font-semibold text-slate-900">La pièce ne correspond pas au dossier ?</p>
            <p className="mt-2 text-slate-700">
              Le dossier sera annulé et le propriétaire remboursé. La pièce reste au poste.
            </p>
            <div className="mt-5">
              <Field id="guichet-remarque" label="Ce qui ne correspond pas (facultatif)">
                <input
                  id="guichet-remarque"
                  value={remarque}
                  onChange={e => setRemarque(e.target.value)}
                  maxLength={200}
                  autoComplete="off"
                  placeholder="Ex. : autre nom sur la pièce"
                  className={inputClass(false)}
                />
              </Field>
            </div>
            {errorBox}
            <Button size="lg" className="mt-6 w-full" onClick={handleNonConforme} disabled={isLoading}>
              {isLoading ? 'Annulation…' : 'Annuler le dossier'}
            </Button>
            <button
              type="button"
              onClick={() => {
                setNonConforme('non');
                setError(null);
              }}
              className="mt-4 w-full min-h-11 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Retour
            </button>
          </motion.div>
        ) : (
          <motion.div key="dossier" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="p-4 sm:p-5 bg-emerald-50 border border-emerald-200 rounded-2xl">
              <p className="text-sm text-emerald-800">Pièce gardée au poste</p>
              <p className="mt-0.5 text-lg font-semibold text-slate-900 leading-snug">{reclamation.dossier.document.type_document}</p>

              {/* Ce que le propriétaire a déclaré : à comparer avec la personne au guichet */}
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
                  <dd className="text-base font-medium text-slate-900">{proprietaire?.lieu_naissance || 'Non communiqué'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Date de naissance</dt>
                  <dd className="text-base font-medium text-slate-900">
                    {proprietaire?.date_naissance ? dateFr(proprietaire.date_naissance) : 'Non communiquée'}
                  </dd>
                </div>
                {reclamation.dossier.document.numero_document && (
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-slate-500">Numéro de la pièce gardée</dt>
                    <dd className="font-mono text-base font-medium text-slate-900">{reclamation.dossier.document.numero_document}</dd>
                  </div>
                )}
              </dl>
            </div>

            {!qrToken ? (
              <div className="mt-6 space-y-4">
                <Field id="guichet-owner-id" label="Numéro de la pièce d'identité présentée" required>
                  <input
                    id="guichet-owner-id"
                    value={ownerIdNumber}
                    onChange={e => {
                      setOwnerIdNumber(e.target.value);
                      setError(null);
                    }}
                    autoComplete="off"
                    placeholder="C0123456789"
                    className={`${inputClass(false)} font-mono`}
                  />
                </Field>

                <label className="flex items-start gap-3 p-4 bg-slate-50 rounded-2xl cursor-pointer">
                  <input
                    type="checkbox"
                    checked={identityChecked}
                    onChange={e => {
                      setIdentityChecked(e.target.checked);
                      setError(null);
                    }}
                    className="w-5 h-5 mt-0.5 shrink-0 accent-indigo-600"
                  />
                  <span className="text-slate-800">La personne présente correspond aux informations du dossier.</span>
                </label>

                {errorBox}

                <Button size="lg" className="w-full" onClick={handleValidate} disabled={isLoading}>
                  {isLoading ? 'Validation…' : 'Afficher le code de décharge'}
                  {!isLoading && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
                </Button>

                <button
                  type="button"
                  onClick={() => {
                    setNonConforme('confirmer');
                    setError(null);
                  }}
                  className="w-full min-h-11 text-sm font-medium text-rose-700 hover:text-rose-900 cursor-pointer"
                >
                  La pièce ne correspond pas au dossier
                </button>
              </div>
            ) : (
              <div className="mt-6">
                <QRCodeReveal
                  qrCodeToken={qrToken}
                  signed={signed}
                  confirming={confirming}
                  secondsLeft={secondsLeft}
                  regenerating={isLoading}
                  onRegenerate={handleValidate}
                  onScanConfirmed={handleConfirmScan}
                />
                {errorBox}
              </div>
            )}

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
      {scanning && (
        <CodeScanner
          onClose={() => setScanning(false)}
          onScan={value => {
            setScanning(false);
            setCodeToValidate(value.toUpperCase());
          }}
        />
      )}
    </div>
  );
}
