import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, X, Check, Sparkles, AlertCircle, Smartphone, ShieldCheck } from 'lucide-react';
import { User } from '../types';
import { compte } from '../api/klata';
import { ApiError } from '../api/client';
import { telephoneApi, telephoneValide, versUtilisateur } from '../api/conversion';
import { ApiConnexion } from '../api/types';
import { LieuInput } from './declaration/localisationKit';
import Button from './ui/Button';
import { LogoMark } from './ui/Logo';
import { Field, inputClass, PhotoSlot } from './declaration/formKit';

interface OTPAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** declarationsRattachees : déclarations faites sans compte sous ce numéro, rattachées à la connexion */
  onLoginSuccess: (user: User, declarationsRattachees: number) => void;
  /** Ouverture directe sur la connexion ou sur l'inscription */
  defaultMode?: Mode;
}

type Mode = 'login' | 'register';
type Errors = Record<string, string>;

const REGISTER_STEPS = [
  { label: 'Identité', title: 'Comment vous appelez-vous ?', hint: 'Comme sur votre pièce d’identité.' },
  { label: 'Contact', title: 'Où vous joindre ?', hint: 'Votre numéro sert à vous identifier et à recevoir la récompense.' },
  { label: 'Vérification', title: 'Votre pièce d’identité', hint: 'Elle reste privée, jamais publiée.' },
];

const PITCH = {
  badge: 'Votre espace KLATA',
  lines: [
    { icon: Smartphone, text: 'Un seul compte pour vos pièces perdues et trouvées.' },
    { icon: ShieldCheck, text: 'Tout passe par un commissariat partenaire.' },
  ],
};

/** Durée de validité d'un code (OTP_VALIDITE_MINUTES côté backend) */
const VALIDITE_CODE = 300;

const messageErreur = (erreur: unknown) =>
  erreur instanceof ApiError ? erreur.champ('telephone') ?? erreur.champ('otp_code') ?? erreur.message : 'Une erreur est survenue.';

export default function OTPAuthModal({ isOpen, onClose, onLoginSuccess, defaultMode = 'login' }: OTPAuthModalProps) {
  const [mode, setMode] = useState<Mode>(defaultMode);
  const [step, setStep] = useState(0); // étapes d'inscription
  const [onOtp, setOnOtp] = useState(false);

  const [phoneNumber, setPhoneNumber] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [city, setCity] = useState('Abidjan');
  const [address, setAddress] = useState('');
  const [rectoPhoto, setRectoPhoto] = useState<string | null>(null);
  const [versoPhoto, setVersoPhoto] = useState<string | null>(null);

  const [otpCode, setOtpCodeState] = useState(['', '', '', '', '', '']);
  /**
   * Chiffres saisis, tenus à jour à chaque frappe : une saisie très rapide
   * (remplissage automatique du SMS) ne perd aucun chiffre entre deux rendus.
   */
  const otpRef = useRef(['', '', '', '', '', '']);
  const setOtpCode = (digits: string[]) => {
    otpRef.current = digits;
    setOtpCodeState(digits);
  };
  const [timer, setTimer] = useState(VALIDITE_CODE);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [notice, setNotice] = useState('');

  const headingRef = useRef<HTMLHeadingElement>(null);
  /** Code déjà vérifié : un nouvel essai ne renvoie que le profil (le code ne sert qu'une fois) */
  const connexionRef = useRef<ApiConnexion | null>(null);

  /** Termine la connexion avec le profil tel qu'il est enregistré. */
  const finishLogin = async (connexion: ApiConnexion) => {
    const profil = await compte.profil();
    connexionRef.current = null;
    onLoginSuccess(versUtilisateur(profil), connexion.declarations_rattachees);
    onClose();
  };

  /** Fermer après un code vérifié : la personne est connectée, même sans profil complet. */
  const handleClose = () => {
    const connexion = connexionRef.current;
    if (connexion) {
      finishLogin(connexion).catch(() => onClose());
      return;
    }
    onClose();
  };
  const pitch = PITCH;

  useEffect(() => {
    if (!onOtp || timer <= 0) return;
    const interval = setInterval(() => setTimer(t => t - 1), 1000);
    return () => clearInterval(interval);
  }, [onOtp, timer]);

  // Ouverture : on se place sur la connexion ou l'inscription demandée
  useEffect(() => {
    if (!isOpen) return;
    setMode(defaultMode);
    setStep(0);
    setOnOtp(false);
    setErrors({});
    setNotice('');
  }, [isOpen, defaultMode]);

  // Remise à zéro à la fermeture
  useEffect(() => {
    if (isOpen) return;
    setMode(defaultMode);
    setStep(0);
    setOnOtp(false);
    setPhoneNumber('');
    setFirstName('');
    setLastName('');
    setCity('Abidjan');
    setAddress('');
    setRectoPhoto(null);
    setVersoPhoto(null);
    setOtpCode(['', '', '', '', '', '']);
    setTimer(VALIDITE_CODE);
    connexionRef.current = null;
    setIsSubmitting(false);
    setErrors({});
    setNotice('');
  }, [isOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && handleClose();
    if (isOpen) window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const clear = (key: string) =>
    setErrors(prev => {
      if (!prev[key]) return prev;
      const { [key]: _removed, ...rest } = prev;
      return rest;
    });

  // Lu au moment du clic : pendant l'animation de bascule, l'ancien bouton reste actif
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const parcours = () => (modeRef.current === 'login' ? 'connexion' : 'inscription');

  const focusHeading = () => requestAnimationFrame(() => headingRef.current?.focus({ preventScroll: true }));

  const validate = (): Errors => {
    const e: Errors = {};
    if (mode === 'login') {
      if (!telephoneValide(phoneNumber)) e.phone = 'Numéro ivoirien à 10 chiffres, par exemple 07 01 02 03 04.';
      return e;
    }
    if (step === 0) {
      if (!firstName.trim()) e.firstName = 'Indiquez votre prénom.';
      if (!lastName.trim()) e.lastName = 'Indiquez votre nom.';
    }
    if (step === 1) {
      if (!telephoneValide(phoneNumber)) e.phone = 'Numéro ivoirien à 10 chiffres, par exemple 07 01 02 03 04.';
      if (!city.trim()) e.city = 'Indiquez votre ville.';
      if (!address.trim()) e.address = 'Indiquez votre quartier ou adresse.';
    }
    if (step === 2) {
      if (!rectoPhoto) e.recto = 'Ajoutez le recto.';
      if (!versoPhoto) e.verso = 'Ajoutez le verso.';
    }
    return e;
  };

  const sendOtp = async () => {
    setIsSubmitting(true);
    try {
      const reponse = await compte.envoyerCode(telephoneApi(phoneNumber), parcours());
      setOnOtp(true);
      setTimer(VALIDITE_CODE);
      setOtpCode(['', '', '', '', '', '']);
      // En développement, le backend renvoie le code (EXPOSE_OTP) : pas de SMS en local
      setNotice(reponse.otp ? `Démonstration : votre code est ${reponse.otp}` : 'Code envoyé par SMS.');
      focusHeading();
      // Pas de vol du focus si la saisie a déjà commencé (sinon un chiffre tapé vite est écrasé)
      setTimeout(() => {
        const dejaEnSaisie = otpRef.current.some(Boolean) || document.activeElement?.id?.startsWith('otp-');
        if (!dejaEnSaisie) document.getElementById('otp-0')?.focus();
      }, 300);
    } catch (erreur) {
      // Numéro sans compte à la connexion, ou déjà inscrit : on bascule vers le bon parcours
      if (erreur instanceof ApiError && (erreur.status === 404 || erreur.status === 409)) {
        setMode(erreur.status === 404 ? 'register' : 'login');
        setStep(0);
        setOnOtp(false);
        setErrors({});
        setNotice(erreur.message);
        focusHeading();
        return;
      }
      // Le champ téléphone n'est pas affiché à la dernière étape de l'inscription : message en haut
      setErrors({ phone: messageErreur(erreur), general: messageErreur(erreur) });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleNext = (e: React.FormEvent) => {
    e.preventDefault();
    const found = validate();
    if (Object.keys(found).length > 0) {
      setErrors(found);
      const first = Object.keys(found)[0];
      document.getElementById(first === 'phone' ? 'auth-phone' : `auth-${first}`)?.focus();
      return;
    }
    setErrors({});
    if (mode === 'login' || step === REGISTER_STEPS.length - 1) {
      sendOtp();
      return;
    }
    setStep(s => s + 1);
    focusHeading();
  };

  const setOtpDigit = (index: number, value: string) => {
    const digits = value.replace(/\D/g, '');
    if (value && !digits) return;
    clear('otp');
    // Code collé ou rempli depuis le SMS : les 6 chiffres d'un coup
    if (digits.length >= 6) {
      setOtpCode(digits.slice(0, 6).split(''));
      document.getElementById('otp-5')?.focus();
      return;
    }
    // À partir des chiffres déjà saisis (référence à jour), jamais d'un état en retard
    const next = [...otpRef.current];
    next[index] = digits.slice(-1);
    setOtpCode(next);
    if (digits && index < 5) document.getElementById(`otp-${index + 1}`)?.focus();
  };

  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = otpRef.current.join('');
    if (code.length < 6) {
      setErrors({ otp: 'Saisissez les 6 chiffres.' });
      return;
    }

    setIsSubmitting(true);
    try {
      if (!connexionRef.current) {
        connexionRef.current = await compte.verifierCode(telephoneApi(phoneNumber), code, parcours());
      }
      const connexion = connexionRef.current;
      const profil = await compte.profil();
      // Inscription : on complète le profil, sans écraser un compte déjà renseigné
      if (mode === 'register' && !profil.first_name) {
        await compte.completerProfil({
          prenom: firstName.trim(),
          nom: lastName.trim(),
          ville: city.trim(),
          adresse: address.trim(),
          recto: rectoPhoto ?? undefined,
          verso: versoPhoto ?? undefined,
        });
      }
      await finishLogin(connexion);
    } catch (erreur) {
      setErrors({
        otp: connexionRef.current
          ? `Votre compte est créé, mais votre profil n'a pas été enregistré : ${messageErreur(erreur)} Réessayez (avec une photo plus légère si besoin) ou fermez pour continuer.`
          : messageErreur(erreur),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${(seconds % 60).toString().padStart(2, '0')}`;

  const goBack = () => {
    setErrors({});
    if (onOtp) {
      setOnOtp(false);
      return;
    }
    if (mode === 'register' && step > 0) setStep(s => s - 1);
  };

  const canGoBack = onOtp || (mode === 'register' && step > 0);
  const currentStep = REGISTER_STEPS[step];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      onClick={handleClose}
      id="otp-auth-modal"
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-heading"
        initial={{ opacity: 0, y: 32 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 32 }}
        transition={{ type: 'spring', stiffness: 320, damping: 32 }}
        onClick={e => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-[92vh] flex flex-col bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden"
      >
        {/* En-tête */}
        <div className="relative shrink-0 px-6 pt-6 pb-5 bg-indigo-900 text-white">
          <button
            type="button"
            onClick={handleClose}
            className="absolute top-4 right-4 p-2 text-indigo-100/70 hover:text-white rounded-lg cursor-pointer"
            aria-label="Fermer"
            id="close-otp-modal"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2.5">
            <LogoMark className="w-9 h-9 shrink-0" primary="#FFFFFF" accent="#EE7D4A" title="KLATA" />
            <span className="text-xs font-semibold text-accent-300 uppercase tracking-wider">{pitch.badge}</span>
          </div>

          <h2 id="auth-heading" ref={headingRef} tabIndex={-1} className="mt-3 font-display text-2xl font-semibold outline-none">
            {onOtp ? 'Entrez votre code' : mode === 'login' ? 'Bon retour parmi nous' : 'Créez votre compte'}
          </h2>
          <p className="mt-1 text-sm text-indigo-100/75">
            {onOtp ? `Code envoyé au ${phoneNumber}` : mode === 'login' ? 'Un code par SMS, sans mot de passe.' : 'Deux minutes suffisent.'}
          </p>

          {!onOtp && mode === 'login' && (
            <ul className="mt-4 space-y-1.5">
              {pitch.lines.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-2 text-sm text-indigo-100/80">
                  <Icon className="w-4 h-4 text-accent-300 shrink-0" aria-hidden="true" />
                  {text}
                </li>
              ))}
            </ul>
          )}

          {!onOtp && mode === 'register' && (
            <ol className="mt-4 grid grid-cols-3 gap-2" aria-label="Progression">
              {REGISTER_STEPS.map((s, i) => (
                <li key={s.label} aria-current={i === step ? 'step' : undefined}>
                  <span className={`block h-1.5 rounded-full ${i <= step ? 'bg-accent-500' : 'bg-white/20'}`} />
                  <span className={`mt-1.5 block text-xs ${i === step ? 'text-white' : 'text-indigo-100/50'}`}>{s.label}</span>
                </li>
              ))}
            </ol>
          )}
        </div>

        {/* Contenu */}
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5">
          {errors.general && !onOtp && (
            <p className="mb-4 flex items-start gap-2.5 p-3 bg-rose-50 text-rose-800 rounded-xl text-sm" role="alert">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              {errors.general}
            </p>
          )}

          {notice && (
            <p className="mb-4 flex items-start gap-2.5 p-3 bg-indigo-50 text-indigo-900 rounded-xl text-sm">
              <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-indigo-500" aria-hidden="true" />
              {notice}
            </p>
          )}

          <AnimatePresence mode="wait">
            <motion.div
              key={onOtp ? 'otp' : `${mode}-${step}`}
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.18 }}
            >
              {onOtp ? (
                <form onSubmit={verifyOtp} noValidate id="auth-form">
                  <fieldset>
                    <legend className="text-sm text-slate-600 mb-3">Les 6 chiffres reçus par SMS.</legend>
                    <div className="flex justify-between gap-2" id="otp-inputs-container">
                      {otpCode.map((digit, i) => (
                        <input
                          key={i}
                          id={`otp-${i}`}
                          inputMode="numeric"
                          autoComplete={i === 0 ? 'one-time-code' : 'off'}
                          maxLength={i === 0 ? 6 : 1}
                          value={digit}
                          aria-label={`Chiffre ${i + 1}`}
                          onChange={e => setOtpDigit(i, e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Backspace' && !otpCode[i] && i > 0) document.getElementById(`otp-${i - 1}`)?.focus();
                          }}
                          className={`w-12 h-14 text-center font-mono text-2xl font-semibold rounded-xl border bg-white outline-none transition-all focus:ring-4 ${
                            errors.otp ? 'border-rose-400 focus:ring-rose-100' : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-100'
                          }`}
                        />
                      ))}
                    </div>
                  </fieldset>

                  {errors.otp && (
                    <p className="mt-3 flex items-center gap-2 text-sm text-rose-700" role="alert">
                      <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                      {errors.otp}
                    </p>
                  )}

                  <p className="mt-4 text-sm text-slate-600">
                    {timer > 0 ? (
                      <>Code valable {formatTime(timer)}</>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void sendOtp()}
                        className="font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                      >
                        Renvoyer le code
                      </button>
                    )}
                  </p>
                </form>
              ) : mode === 'login' ? (
                <form onSubmit={handleNext} noValidate id="auth-form">
                  <Field id="auth-phone" label="Numéro de téléphone" required error={errors.phone}>
                    <input
                      id="auth-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      value={phoneNumber}
                      onChange={e => {
                        setPhoneNumber(e.target.value);
                        clear('phone');
                        clear('general');
                      }}
                      placeholder="07 01 02 03 04"
                      className={`${inputClass(!!errors.phone)} font-mono text-lg`}
                    />
                  </Field>
                </form>
              ) : (
                <form onSubmit={handleNext} noValidate id="auth-form">
                  <h3 className="text-lg font-semibold text-slate-900">{currentStep.title}</h3>
                  <p className="mt-1 text-sm text-slate-600">{currentStep.hint}</p>

                  <div className="mt-5 space-y-4">
                    {step === 0 && (
                      <>
                        <Field id="auth-firstName" label="Prénom" required error={errors.firstName}>
                          <input
                            id="auth-firstName"
                            value={firstName}
                            autoComplete="given-name"
                            onChange={e => {
                              setFirstName(e.target.value);
                              clear('firstName');
                            }}
                            placeholder="Kouamé"
                            className={inputClass(!!errors.firstName)}
                          />
                        </Field>
                        <Field id="auth-lastName" label="Nom" required error={errors.lastName}>
                          <input
                            id="auth-lastName"
                            value={lastName}
                            autoComplete="family-name"
                            onChange={e => {
                              setLastName(e.target.value);
                              clear('lastName');
                            }}
                            placeholder="Konan Yao"
                            className={inputClass(!!errors.lastName)}
                          />
                        </Field>
                      </>
                    )}

                    {step === 1 && (
                      <>
                        <Field id="auth-phone" label="Numéro de téléphone" required error={errors.phone}>
                          <input
                            id="auth-phone"
                            type="tel"
                            inputMode="tel"
                            autoComplete="tel"
                            value={phoneNumber}
                            onChange={e => {
                              setPhoneNumber(e.target.value);
                              clear('phone');
                              clear('general');
                            }}
                            placeholder="07 01 02 03 04"
                            className={`${inputClass(!!errors.phone)} font-mono text-lg`}
                          />
                        </Field>

                        <Field id="auth-city" label="Ville" required error={errors.city}>
                          {/* Villes, communes et sous-préfectures de Côte d'Ivoire (saisie libre acceptée) */}
                          <LieuInput
                            id="auth-city"
                            value={city}
                            onChange={texte => {
                              setCity(texte);
                              clear('city');
                            }}
                            hasError={!!errors.city}
                            describedBy={errors.city ? 'auth-city-error' : undefined}
                            placeholder="ex. Abidjan, Bouaké, Daloa"
                          />
                        </Field>

                        <Field id="auth-address" label="Quartier ou adresse" required error={errors.address}>
                          <input
                            id="auth-address"
                            value={address}
                            onChange={e => {
                              setAddress(e.target.value);
                              clear('address');
                            }}
                            placeholder="Cocody, Riviera 3"
                            className={inputClass(!!errors.address)}
                          />
                        </Field>
                      </>
                    )}

                    {step === 2 && (
                      <>
                        <div className="grid grid-cols-2 gap-3">
                          <PhotoSlot
                            id="upload-recto-file"
                            label="Recto"
                            preview={rectoPhoto}
                            error={errors.recto}
                            onChange={url => {
                              setRectoPhoto(url);
                              clear('recto');
                            }}
                          />
                          <PhotoSlot
                            id="upload-verso-file"
                            label="Verso"
                            preview={versoPhoto}
                            error={errors.verso}
                            onChange={url => {
                              setVersoPhoto(url);
                              clear('verso');
                            }}
                          />
                        </div>
                        <p className="text-xs text-slate-500">Photo nette, à plat. Vos numéros ne sont jamais affichés publiquement.</p>
                      </>
                    )}
                  </div>
                </form>
              )}
            </motion.div>
          </AnimatePresence>

        </div>

        {/* Actions */}
        <div className="shrink-0 border-t border-slate-200 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3 bg-white">
          <div className="flex items-center gap-3">
            {canGoBack && (
              <Button variant="ghost" size="lg" onClick={goBack} className="px-3" aria-label="Étape précédente">
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              </Button>
            )}
            <Button
              type="submit"
              form="auth-form"
              size="lg"
              className="flex-1"
              disabled={isSubmitting}
              id={onOtp ? 'submit-otp-btn' : 'submit-phone-btn'}
            >
              {isSubmitting ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" aria-hidden="true" />
                  {onOtp ? 'Vérification…' : 'Envoi du code…'}
                </>
              ) : onOtp ? (
                <>
                  <Check className="w-4 h-4" aria-hidden="true" />
                  Valider le code
                </>
              ) : mode === 'login' || step === REGISTER_STEPS.length - 1 ? (
                <>
                  Recevoir mon code
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              ) : (
                <>
                  Continuer
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              )}
            </Button>
          </div>

          {!onOtp && (
            <p className="text-center text-sm text-slate-600">
              {mode === 'login' ? (
                <>
                  Pas encore de compte ?{' '}
                  <button
                    type="button"
                    id="tab-auth-register"
                    onClick={() => {
                      setMode('register');
                      setStep(0);
                      setErrors({});
                      focusHeading();
                    }}
                    className="font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                  >
                    Créer mon compte
                  </button>
                </>
              ) : (
                <>
                  Déjà inscrit ?{' '}
                  <button
                    type="button"
                    id="tab-auth-login"
                    onClick={() => {
                      setMode('login');
                      setErrors({});
                      focusHeading();
                    }}
                    className="font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                  >
                    Se connecter
                  </button>
                </>
              )}
            </p>
          )}
        </div>
      </motion.div>
    </div>
  );
}
