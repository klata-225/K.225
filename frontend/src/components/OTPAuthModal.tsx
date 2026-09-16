import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Phone, ShieldCheck, ArrowRight, X, Clock, RefreshCw, Upload, CreditCard, Camera, UserCheck, MapPin, Home, Building2 } from 'lucide-react';
import { User, Role } from '../types';

interface OTPAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: (user: User) => void;
  defaultRole: Role;
}

export default function OTPAuthModal({ isOpen, onClose, onLoginSuccess, defaultRole }: OTPAuthModalProps) {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [phoneNumber, setPhoneNumber] = useState('');
  
  // Registration fields
  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [city, setCity] = useState('Abidjan');
  const [address, setAddress] = useState('');
  const [rectoPhoto, setRectoPhoto] = useState<string | null>(null);
  const [versoPhoto, setVersoPhoto] = useState<string | null>(null);

  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [otpCode, setOtpCode] = useState(['', '', '', '', '', '']);
  const [timer, setTimer] = useState(300); // 5 minutes (300s)
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (step === 'otp' && timer > 0) {
      interval = setInterval(() => {
        setTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [step, timer]);

  // Reset all states when modal is closed to prevent retaining previous session's details
  useEffect(() => {
    if (!isOpen) {
      setPhoneNumber('');
      setLastName('');
      setFirstName('');
      setCity('Abidjan');
      setAddress('');
      setRectoPhoto(null);
      setVersoPhoto(null);
      setStep('phone');
      setOtpCode(['', '', '', '', '', '']);
      setTimer(300);
      setIsSubmitting(false);
      setError('');
      setInfoMessage('');
      setAuthMode('login');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleRectoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setRectoPhoto(reader.result as string);
        setError('');
      };
      reader.readAsDataURL(file);
    }
  };

  const handleVersoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setVersoPhoto(reader.result as string);
        setError('');
      };
      reader.readAsDataURL(file);
    }
  };

  const handleGenerateDemoID = () => {
    setRectoPhoto('https://images.unsplash.com/photo-1554774853-aae0a22c8aa4?w=400&auto=format&fit=crop&q=60');
    setVersoPhoto('https://images.unsplash.com/photo-1517486808906-6ca8b3f04846?w=400&auto=format&fit=crop&q=60');
    setInfoMessage('Photos de pièce d\'identité (Recto & Verso) de démonstration générées !');
    setTimeout(() => setInfoMessage(''), 3000);
  };

  const handleSendOTP = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');

    if (!phoneNumber || phoneNumber.length < 8) {
      setError('Veuillez entrer un numéro de téléphone valide.');
      return;
    }

    if (authMode === 'register') {
      if (!lastName.trim()) {
        setError('Veuillez renseigner votre nom de famille.');
        return;
      }
      if (!firstName.trim()) {
        setError('Veuillez renseigner votre prénom.');
        return;
      }
      if (!address.trim()) {
        setError('Veuillez renseigner votre adresse de résidence.');
        return;
      }
      if (!rectoPhoto || !versoPhoto) {
        setError('Veuillez fournir le recto et le verso de votre pièce d\'identité.');
        return;
      }
    }

    setIsSubmitting(true);

    setTimeout(() => {
      setIsSubmitting(false);
      setStep('otp');
      setTimer(300);
      setInfoMessage('SMS envoyé ! Utilisez le code de démonstration : 123456');
    }, 1000);
  };

  const handleOtpChange = (index: number, value: string) => {
    if (isNaN(Number(value))) return;
    const newOtp = [...otpCode];
    newOtp[index] = value;
    setOtpCode(newOtp);

    // Auto-focus next input
    if (value && index < 5) {
      const nextInput = document.getElementById(`otp-${index + 1}`);
      nextInput?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpCode[index] && index > 0) {
      const prevInput = document.getElementById(`otp-${index - 1}`);
      prevInput?.focus();
    }
  };

  const handleVerifyOTP = (e: React.FormEvent) => {
    e.preventDefault();
    const enteredCode = otpCode.join('');
    if (enteredCode.length < 6) {
      setError('Veuillez saisir le code à 6 chiffres.');
      return;
    }

    setIsSubmitting(true);
    setError('');

    setTimeout(() => {
      setIsSubmitting(false);
      if (enteredCode === '123456' || enteredCode === '000000' || enteredCode.startsWith('123')) {
        const finalFullName = authMode === 'register' 
          ? `${firstName.trim()} ${lastName.trim()}`
          : 'Yao Kouassi Stéphane'; // Default placeholder name for easy demo logins
          
        const mockUser: User = {
          id: `user-${Date.now()}`,
          phone: phoneNumber,
          role: defaultRole,
          fullName: finalFullName,
          city: city,
          isVerified: true,
          avatarUrl: `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(finalFullName)}`
        };
        onLoginSuccess(mockUser);
        onClose();
      } else {
        setError('Code OTP incorrect ou expiré. Essayez avec le code "123456".');
      }
    }, 1200);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const handleResend = () => {
    setTimer(300);
    setInfoMessage('Un nouveau code OTP a été simulé sur votre téléphone. Saisissez "123456".');
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/65 backdrop-blur-sm flex justify-center items-start sm:items-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-100 flex flex-col max-h-[90vh] overflow-y-auto my-auto"
        id="otp-auth-modal"
      >
        {/* Header (fixed) */}
        <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50 shrink-0">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-indigo-600 text-white rounded-lg">
              <ShieldCheck className="w-5 h-5" id="otp-icon" />
            </div>
            <div>
              <h3 className="font-bold text-slate-800">
                Authentification Sécurisée
              </h3>
              <p className="text-xs text-slate-500">
                {step === 'phone' ? (authMode === 'login' ? 'Connectez-vous à votre espace' : 'Inscrivez-vous en 1 minute') : 'Validation du numéro'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:bg-slate-200 rounded-lg transition-colors"
            id="close-otp-modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <div className="overflow-y-auto p-6 flex-1">
          {error && (
            <div className="mb-4 p-3 bg-rose-50 text-rose-700 text-xs font-medium rounded-xl border border-rose-100" id="otp-error">
              {error}
            </div>
          )}

          {infoMessage && (
            <div className="mb-4 p-3 bg-emerald-50 text-emerald-700 text-xs font-medium rounded-xl border border-emerald-100" id="otp-info">
              {infoMessage}
            </div>
          )}

          {/* Mode Tabs (Only visible when entering details) */}
          {step === 'phone' && (
            <div className="flex bg-slate-100 p-1 rounded-xl mb-6">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setError('');
                  setInfoMessage('');
                }}
                className={`flex-1 py-2 text-center text-xs font-bold rounded-lg transition-all ${
                  authMode === 'login'
                    ? 'bg-white text-indigo-600 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
                id="tab-auth-login"
              >
                Connexion
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setError('');
                  setInfoMessage('');
                }}
                className={`flex-1 py-2 text-center text-xs font-bold rounded-lg transition-all ${
                  authMode === 'register'
                    ? 'bg-white text-indigo-600 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
                id="tab-auth-register"
              >
                Inscription
              </button>
            </div>
          )}

          <AnimatePresence mode="wait">
            {step === 'phone' ? (
              <motion.form
                key="phone-step"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 10 }}
                onSubmit={handleSendOTP}
                className="space-y-4"
              >
                {/* LOGIN FIELDS */}
                {authMode === 'login' && (
                  <div className="space-y-4">
                    <div className="p-4 bg-slate-50 border border-slate-100 rounded-xl text-center space-y-2 mb-2">
                      <p className="text-xs text-slate-500 leading-relaxed">
                        Entrez votre numéro de téléphone pour recevoir un code d'authentification instantané.
                      </p>
                    </div>
                  </div>
                )}

                {/* REGISTER FIELDS */}
                {authMode === 'register' && (
                  <div className="space-y-4 animate-fade-in">
                    {/* Nom & Prénom */}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                          Prénom
                        </label>
                        <input
                          type="text"
                          required
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          placeholder="ex: Mamadou"
                          className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all text-xs text-slate-800 outline-none font-medium"
                          id="register-firstname"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                          Nom de famille
                        </label>
                        <input
                          type="text"
                          required
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          placeholder="ex: Diallo"
                          className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all text-xs text-slate-800 outline-none font-medium"
                          id="register-lastname"
                        />
                      </div>
                    </div>

                    {/* Ville & Adresse */}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                          Ville
                        </label>
                        <select
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all text-xs text-slate-700 outline-none font-medium"
                          id="register-city"
                        >
                          <option value="Abidjan">Abidjan</option>
                          <option value="Yamoussoukro">Yamoussoukro</option>
                          <option value="Bouaké">Bouaké</option>
                          <option value="San-Pédro">San-Pédro</option>
                          <option value="Korhogo">Korhogo</option>
                          <option value="Daloa">Daloa</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                          Adresse
                        </label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
                            <Home className="w-3.5 h-3.5" />
                          </div>
                          <input
                            type="text"
                            required
                            value={address}
                            onChange={(e) => setAddress(e.target.value)}
                            placeholder="Quartier, Rue..."
                            className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all text-xs text-slate-800 outline-none font-medium"
                            id="register-address"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Identité Recto / Verso */}
                    <div className="space-y-2">
                      <div className="flex justify-between items-center">
                        <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider">
                          Pièce d'identité officielle
                        </label>
                        <button
                          type="button"
                          onClick={handleGenerateDemoID}
                          className="text-[10px] font-bold text-indigo-600 hover:underline cursor-pointer"
                        >
                          Simuler pièces démo
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        {/* Recto Upload */}
                        <div className="relative group">
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleRectoChange}
                            className="hidden"
                            id="upload-recto-file"
                          />
                          <label
                            htmlFor="upload-recto-file"
                            className={`flex flex-col items-center justify-center p-3 h-24 border-2 border-dashed rounded-xl cursor-pointer transition-all ${
                              rectoPhoto 
                                ? 'border-emerald-400 bg-emerald-50/20' 
                                : 'border-slate-200 hover:border-indigo-400 bg-slate-50/50 hover:bg-slate-50'
                            }`}
                          >
                            {rectoPhoto ? (
                              <div className="text-center">
                                <img
                                  src={rectoPhoto}
                                  alt="ID Recto"
                                  className="w-full h-16 object-cover rounded"
                                  referrerPolicy="no-referrer"
                                />
                                <span className="text-[9px] text-emerald-600 font-bold block mt-1">Recto Chargé</span>
                              </div>
                            ) : (
                              <div className="text-center space-y-1">
                                <Camera className="w-5 h-5 mx-auto text-slate-400 group-hover:text-indigo-500" />
                                <span className="text-[10px] font-bold text-slate-600 block">Recto (Face)</span>
                                <span className="text-[8px] text-slate-400 block">Cliquez pour ajouter</span>
                              </div>
                            )}
                          </label>
                        </div>

                        {/* Verso Upload */}
                        <div className="relative group">
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleVersoChange}
                            className="hidden"
                            id="upload-verso-file"
                          />
                          <label
                            htmlFor="upload-verso-file"
                            className={`flex flex-col items-center justify-center p-3 h-24 border-2 border-dashed rounded-xl cursor-pointer transition-all ${
                              versoPhoto 
                                ? 'border-emerald-400 bg-emerald-50/20' 
                                : 'border-slate-200 hover:border-indigo-400 bg-slate-50/50 hover:bg-slate-50'
                            }`}
                          >
                            {versoPhoto ? (
                              <div className="text-center">
                                <img
                                  src={versoPhoto}
                                  alt="ID Verso"
                                  className="w-full h-16 object-cover rounded"
                                  referrerPolicy="no-referrer"
                                />
                                <span className="text-[9px] text-emerald-600 font-bold block mt-1">Verso Chargé</span>
                              </div>
                            ) : (
                              <div className="text-center space-y-1">
                                <Camera className="w-5 h-5 mx-auto text-slate-400 group-hover:text-indigo-500" />
                                <span className="text-[10px] font-bold text-slate-600 block">Verso (Dos)</span>
                                <span className="text-[8px] text-slate-400 block">Cliquez pour ajouter</span>
                              </div>
                            )}
                          </label>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* COMMON PHONE FIELD */}
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                    Numéro de Téléphone
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none text-slate-400">
                      <Phone className="w-4 h-4" />
                    </div>
                    <input
                      type="tel"
                      required
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="+225 07 01 02 03 04"
                      className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all text-sm text-slate-800 outline-none font-mono font-medium"
                      id="otp-phone-input"
                    />
                  </div>
                  <p className="mt-1.5 text-[10px] text-slate-400">
                    Sert d'identifiant unique pour sécuriser vos échanges et vous joindre.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full flex items-center justify-center gap-2 px-5 py-3.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-semibold rounded-xl transition-all shadow-md shadow-indigo-200 cursor-pointer text-sm"
                  id="submit-phone-btn"
                >
                  {isSubmitting ? 'Envoi en cours...' : 'Recevoir le code OTP'}
                  <ArrowRight className="w-4 h-4" />
                </button>

                <div className="relative flex py-3 items-center">
                  <div className="flex-grow border-t border-slate-150"></div>
                  <span className="flex-shrink mx-3 text-[10px] text-slate-400 font-extrabold uppercase tracking-wider">OU (DÉMO / TEST RAPIDE)</span>
                  <div className="flex-grow border-t border-slate-150"></div>
                </div>

                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      const demoUser: User = {
                        id: 'user-inventeur-demo',
                        phone: '+225 01 02 03 04 05',
                        role: 'INVENTEUR',
                        fullName: 'Amadou Diallo (Démo Inventeur)',
                        city: 'Abidjan',
                        isVerified: true,
                        avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=AmadouDiallo'
                      };
                      onLoginSuccess(demoUser);
                      onClose();
                    }}
                    className="w-full py-3 px-4 bg-emerald-50 hover:bg-emerald-100/80 text-emerald-950 hover:text-emerald-900 border border-emerald-100 rounded-xl font-bold text-xs transition-all flex items-center justify-between cursor-pointer group"
                    id="demo-inventeur-login-btn"
                  >
                    <div className="flex items-center gap-2.5 text-left">
                      <div className="p-1.5 bg-emerald-600 text-white rounded-lg group-hover:scale-105 transition-transform shrink-0">
                        <UserCheck className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="block font-black text-xs text-emerald-950">Espace Inventeur (Démo)</span>
                        <span className="block text-[10px] text-slate-400 font-bold">Amadou Diallo (A déposé des documents)</span>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-emerald-500 group-hover:translate-x-0.5 transition-transform shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const demoUser: User = {
                        id: 'user-perdant-demo',
                        phone: '+225 07 45 21 11 89',
                        role: 'PERDANT',
                        fullName: 'Koffi Konan Jean-Pierre',
                        city: 'Abidjan',
                        isVerified: true,
                        avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=KoffiKonan'
                      };
                      onLoginSuccess(demoUser);
                      onClose();
                    }}
                    className="w-full py-3 px-4 bg-rose-50 hover:bg-rose-100/80 text-rose-950 hover:text-rose-900 border border-rose-100 rounded-xl font-bold text-xs transition-all flex items-center justify-between cursor-pointer group"
                    id="demo-perdant-login-btn"
                  >
                    <div className="flex items-center gap-2.5 text-left">
                      <div className="p-1.5 bg-rose-500 text-white rounded-lg group-hover:scale-105 transition-transform shrink-0">
                        <UserCheck className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="block font-black text-xs text-rose-950">Espace Propriétaire/Perdant (Démo)</span>
                        <span className="block text-[10px] text-slate-400 font-bold">Koffi Konan Jean-Pierre (A perdu son permis)</span>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-rose-500 group-hover:translate-x-0.5 transition-transform shrink-0" />
                  </button>
                </div>
              </motion.form>
            ) : (
              <motion.form
                key="otp-step"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 10 }}
                onSubmit={handleVerifyOTP}
                className="space-y-6"
              >
                <div className="text-center">
                  <p className="text-sm text-slate-600">
                    Saisissez le code de validation envoyé au <strong className="text-slate-800">{phoneNumber}</strong>
                  </p>
                </div>

                <div className="flex justify-center gap-2" id="otp-inputs-container">
                  {otpCode.map((digit, index) => (
                    <input
                      key={index}
                      id={`otp-${index}`}
                      type="text"
                      maxLength={1}
                      value={digit}
                      onChange={(e) => handleOtpChange(index, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(index, e)}
                      className="w-12 h-14 text-center text-xl font-bold bg-slate-50 border-2 border-slate-200 rounded-xl focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none transition-all text-slate-800"
                    />
                  ))}
                </div>

                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    Valide pendant : <strong className="text-indigo-600 font-mono">{formatTime(timer)}</strong>
                  </span>

                  <button
                    type="button"
                    onClick={handleResend}
                    disabled={timer > 240}
                    className="flex items-center gap-1 text-indigo-600 font-medium hover:underline disabled:text-slate-300 disabled:no-underline cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Renvoyer
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-semibold rounded-xl transition-all shadow-md shadow-indigo-200 cursor-pointer text-sm"
                  id="submit-otp-btn"
                >
                  {isSubmitting ? 'Vérification...' : 'Valider et continuer'}
                </button>

                <button
                  type="button"
                  onClick={() => setStep('phone')}
                  className="w-full text-center text-xs text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                >
                  Modifier le numéro de téléphone
                </button>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}

