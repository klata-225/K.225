import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, X, Check, Sparkles, AlertCircle, Smartphone, ShieldCheck, Gift } from 'lucide-react';
import { User, Role } from '../types';
import { POPULAR_CITIES } from '../data';
import Button from './ui/Button';
import { LogoMark } from './ui/Logo';
import { Field, inputClass, PhotoSlot } from './declaration/formKit';

interface OTPAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: (user: User) => void;
  /** Rôle pré-choisi, ou null quand l'utilisateur n'a pas encore choisi */
  defaultRole: Role | null;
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

const ROLE_PITCH: Record<string, { badge: string; lines: { icon: React.ElementType; text: string }[] }> = {
  INVENTEUR: {
    badge: 'Espace inventeur',
    lines: [
      { icon: Gift, text: 'Recevez la récompense par Mobile Money.' },
      { icon: ShieldCheck, text: 'Aucune rencontre : tout passe par le commissariat.' },
    ],
  },
  NEUTRE: {
    badge: 'Votre espace KLATA',
    lines: [
      { icon: Smartphone, text: 'Suivez vos pièces, perdues comme trouvées.' },
      { icon: ShieldCheck, text: 'Tout passe par un commissariat partenaire.' },
    ],
  },
  PERDANT: {
    badge: 'Espace propriétaire',
    lines: [
      { icon: Smartphone, text: 'Suivez vos pièces déclarées en temps réel.' },
      { icon: ShieldCheck, text: 'Votre récompense reste bloquée jusqu’à la remise.' },
    ],
  },
};

export default function OTPAuthModal({ isOpen, onClose, onLoginSuccess, defaultRole, defaultMode = 'login' }: OTPAuthModalProps) {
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

  const [otpCode, setOtpCode] = useState(['', '', '', '', '', '']);
  const [timer, setTimer] = useState(300);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [notice, setNotice] = useState('');

  const headingRef = useRef<HTMLHeadingElement>(null);
  const pitch = (defaultRole && ROLE_PITCH[defaultRole]) ?? ROLE_PITCH.NEUTRE;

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
    setTimer(300);
    setIsSubmitting(false);
    setErrors({});
    setNotice('');
  }, [isOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    if (isOpen) window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const clear = (key: string) =>
    setErrors(prev => {
      if (!prev[key]) return prev;
      const { [key]: _removed, ...rest } = prev;
      return rest;
    });

  const focusHeading = () => requestAnimationFrame(() => headingRef.current?.focus({ preventScroll: true }));

  const validate = (): Errors => {
    const e: Errors = {};
    if (mode === 'login') {
      if (phoneNumber.replace(/\D/g, '').length < 8) e.phone = 'Numéro incomplet.';
      return e;
    }
    if (step === 0) {
      if (!firstName.trim()) e.firstName = 'Indiquez votre prénom.';
      if (!lastName.trim()) e.lastName = 'Indiquez votre nom.';
    }
    if (step === 1) {
      if (phoneNumber.replace(/\D/g, '').length < 8) e.phone = 'Numéro incomplet.';
      if (!address.trim()) e.address = 'Indiquez votre quartier ou adresse.';
    }
    if (step === 2) {
      if (!rectoPhoto) e.recto = 'Ajoutez le recto.';
      if (!versoPhoto) e.verso = 'Ajoutez le verso.';
    }
    return e;
  };

  const sendOtp = () => {
    setIsSubmitting(true);
    setTimeout(() => {
      setIsSubmitting(false);
      setOnOtp(true);
      setTimer(300);
      setNotice('SMS envoyé. Code de démonstration : 123456');
      focusHeading();
      setTimeout(() => document.getElementById('otp-0')?.focus(), 300);
    }, 800);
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
    if (value && isNaN(Number(value))) return;
    const next = [...otpCode];
    next[index] = value.slice(-1);
    setOtpCode(next);
    clear('otp');
    if (value && index < 5) document.getElementById(`otp-${index + 1}`)?.focus();
  };

  const verifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    const code = otpCode.join('');
    if (code.length < 6) {
      setErrors({ otp: 'Saisissez les 6 chiffres.' });
      return;
    }

    setIsSubmitting(true);
    setTimeout(() => {
      setIsSubmitting(false);
      if (code === '123456' || code === '000000' || code.startsWith('123')) {
        const fullName = mode === 'register' ? `${firstName.trim()} ${lastName.trim()}` : 'Yao Kouassi Stéphane';
        onLoginSuccess({
          id: `user-${Date.now()}`,
          phone: phoneNumber,
          role: defaultRole ?? 'PERDANT',
          fullName,
          city,
          isVerified: true,
          avatarUrl: `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(fullName)}`,
        });
        onClose();
      } else {
        setErrors({ otp: 'Code incorrect. Essayez 123456.' });
      }
    }, 1000);
  };

  const loginAsDemo = (user: User) => {
    onLoginSuccess(user);
    onClose();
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
      onClick={onClose}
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
            onClick={onClose}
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
                          maxLength={1}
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
                        onClick={() => {
                          setTimer(300);
                          setNotice('Nouveau code envoyé. Saisissez 123456.');
                        }}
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
                            }}
                            placeholder="07 01 02 03 04"
                            className={`${inputClass(!!errors.phone)} font-mono text-lg`}
                          />
                        </Field>

                        <Field id="auth-city" label="Ville" required>
                          <select id="auth-city" value={city} onChange={e => setCity(e.target.value)} className={inputClass()}>
                            {[...new Set(POPULAR_CITIES)].map(c => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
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
                        <button
                          type="button"
                          onClick={() => {
                            setRectoPhoto('https://images.unsplash.com/photo-1554774853-aae0a22c8aa4?w=400&auto=format&fit=crop&q=60');
                            setVersoPhoto('https://images.unsplash.com/photo-1517486808906-6ca8b3f04846?w=400&auto=format&fit=crop&q=60');
                            setErrors({});
                            setNotice('Photos de démonstration ajoutées.');
                          }}
                          className="min-h-11 text-sm font-medium text-indigo-600 hover:text-indigo-800 cursor-pointer"
                        >
                          Utiliser des photos de démonstration
                        </button>
                      </>
                    )}
                  </div>
                </form>
              )}
            </motion.div>
          </AnimatePresence>

          {/* Raccourcis de démonstration */}
          {!onOtp && mode === 'login' && (
            <div className="mt-6 pt-5 border-t border-slate-200">
              <p className="text-xs font-semibold text-slate-500">Démonstration : entrer sans code</p>
              <div className="mt-2 space-y-2">
                <button
                  type="button"
                  id="demo-inventeur-login-btn"
                  onClick={() =>
                    loginAsDemo({
                      id: 'user-inventeur-demo',
                      phone: '+225 01 02 03 04 05',
                      role: 'INVENTEUR',
                      fullName: 'Amadou Diallo',
                      city: 'Abidjan',
                      isVerified: true,
                      avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=AmadouDiallo',
                    })
                  }
                  className="w-full flex items-center justify-between gap-3 p-3 min-h-14 rounded-xl border border-slate-200 text-left hover:border-emerald-300 hover:bg-emerald-50/40 transition-colors cursor-pointer"
                >
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">Amadou Diallo</span>
                    <span className="block text-xs text-slate-500">Inventeur</span>
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  id="demo-perdant-login-btn"
                  onClick={() =>
                    loginAsDemo({
                      id: 'user-perdant-demo',
                      phone: '+225 07 45 21 11 89',
                      role: 'PERDANT',
                      fullName: 'Koffi Konan Jean-Pierre',
                      city: 'Abidjan',
                      isVerified: true,
                      avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=KoffiKonan',
                    })
                  }
                  className="w-full flex items-center justify-between gap-3 p-3 min-h-14 rounded-xl border border-slate-200 text-left hover:border-accent-300 hover:bg-accent-50/40 transition-colors cursor-pointer"
                >
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">Koffi Konan Jean-Pierre</span>
                    <span className="block text-xs text-slate-500">Propriétaire</span>
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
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
