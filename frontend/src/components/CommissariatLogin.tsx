import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, AlertCircle, FileSignature, ShieldCheck, History, Smartphone } from 'lucide-react';
import Logo, { LogoMark, LogoWatermark } from './ui/Logo';
import Button from './ui/Button';
import { Field, inputClass } from './declaration/formKit';
import { commissariat, compte } from '../api/klata';
import { ApiError, enregistrerJetons } from '../api/client';
import { ApiAgent } from '../api/types';
import { telephoneApi, telephoneValide } from '../api/conversion';

interface CommissariatLoginProps {
  /** Agent habilité : son profil et son poste, tels qu'enregistrés par KLATA */
  onLoginSuccess: (agent: ApiAgent) => void;
  onBackToHome?: () => void;
}

const GUARANTEES = [
  { icon: FileSignature, title: 'Chaque acte est signé', text: "Dépôt et restitution sont horodatés au nom de l'agent de garde." },
  { icon: ShieldCheck, title: 'Fonds bloqués par KLATA', text: "La récompense ne part qu'après votre validation au guichet." },
  { icon: History, title: 'Registre consultable', text: 'Les pièces consignées de votre poste restent accessibles à tout moment.' },
];

const errorText = (error: unknown) =>
  error instanceof ApiError ? error.champ('telephone') ?? error.champ('otp_code') ?? error.message : 'Une erreur est survenue.';

export default function CommissariatLogin({ onLoginSuccess, onBackToHome }: CommissariatLoginProps) {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const sendCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!telephoneValide(phone)) {
      setError('Numéro ivoirien à 10 chiffres, par exemple 07 01 02 03 04.');
      document.getElementById('agent-phone')?.focus();
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      const reponse = await compte.envoyerCode(telephoneApi(phone));
      setCodeSent(true);
      setCode('');
      setNotice(reponse.otp ? `Développement : votre code est ${reponse.otp}` : 'Code envoyé par SMS.');
      setTimeout(() => document.getElementById('agent-code')?.focus(), 50);
    } catch (erreur) {
      setError(errorText(erreur));
    } finally {
      setIsLoading(false);
    }
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setError('Saisissez les 6 chiffres reçus par SMS.');
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      await compte.verifierCode(telephoneApi(phone), code, 'agent');
      try {
        onLoginSuccess(await commissariat.moi());
      } catch (erreur) {
        // Numéro vérifié mais sans habilitation : on ne garde pas la session
        enregistrerJetons(null, 'agent');
        setError(
          erreur instanceof ApiError && erreur.status === 403
            ? "Ce numéro n'est pas enregistré comme agent d'un poste partenaire. Contactez KLATA."
            : errorText(erreur)
        );
      }
    } catch (erreur) {
      setError(errorText(erreur));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden animate-fade-in">
      {/* Colonne institutionnelle */}
      <aside className="relative lg:col-span-5 bg-indigo-900 text-white p-6 sm:p-8 lg:p-10 overflow-hidden">
        <LogoWatermark className="hidden lg:block -bottom-10 -right-12" size="w-64 h-64" opacity={0.06} />

        <div className="relative flex items-center justify-between gap-4">
          <Logo tone="dark" />
          <span className="flex h-6 w-9 rounded-sm overflow-hidden shrink-0 ring-1 ring-white/20" role="img" aria-label="Drapeau de la Côte d'Ivoire">
            <span className="flex-1 bg-[#FF8C00]" />
            <span className="flex-1 bg-white" />
            <span className="flex-1 bg-[#009E60]" />
          </span>
        </div>

        <div className="relative mt-8 lg:mt-12 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-accent-300">
            République de Côte d'Ivoire · Ministère de l'Intérieur
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight leading-tight">
            Portail des commissariats partenaires
          </h1>
          <p className="text-sm text-indigo-100/75 leading-relaxed">
            Réservé aux agents de garde habilités, pour enregistrer un dépôt et valider la restitution d'une pièce consignée.
          </p>
        </div>

        <ul className="relative mt-8 space-y-4 lg:mt-10">
          {GUARANTEES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-3">
              <span className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{title}</span>
                <span className="block text-xs text-indigo-100/70 leading-relaxed">{text}</span>
              </span>
            </li>
          ))}
        </ul>

        {onBackToHome && (
          <button
            type="button"
            onClick={onBackToHome}
            className="relative mt-8 inline-flex items-center gap-2 min-h-11 text-sm font-medium text-indigo-100 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Retour au site
          </button>
        )}
      </aside>

      {/* Formulaire */}
      <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">Identification de l'agent</h2>
            <p className="mt-1 text-sm text-slate-600">
              Connexion par code SMS, avec le numéro enregistré par KLATA pour votre poste.
            </p>
          </div>
          <LogoMark className="w-9 h-9 shrink-0 lg:hidden" title="KLATA" />
        </div>

        {error && (
          <p className="mt-5 flex items-start gap-2.5 p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-sm animate-shake" role="alert">
            <AlertCircle className="w-5 h-5 shrink-0 text-rose-600" aria-hidden="true" />
            {error}
          </p>
        )}

        {notice && codeSent && !error && (
          <p className="mt-5 p-3.5 bg-indigo-50 text-indigo-900 rounded-xl text-sm">{notice}</p>
        )}

        {!codeSent ? (
          <form onSubmit={sendCode} noValidate className="mt-6 space-y-4">
            <Field id="agent-phone" label="Numéro de téléphone professionnel" required>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-4 flex items-center text-slate-400 pointer-events-none">
                  <Smartphone className="w-4 h-4" aria-hidden="true" />
                </span>
                <input
                  id="agent-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={e => {
                    setPhone(e.target.value);
                    setError('');
                  }}
                  placeholder="07 01 02 03 04"
                  className={`${inputClass(!!error)} pl-11 font-mono text-lg`}
                />
              </div>
            </Field>

            <Button type="submit" size="lg" className="w-full" disabled={isLoading} id="commissariat-send-code-btn">
              {isLoading ? 'Envoi du code…' : 'Recevoir mon code'}
              {!isLoading && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
            </Button>
          </form>
        ) : (
          <form onSubmit={verify} noValidate className="mt-6 space-y-4">
            <Field id="agent-code" label={`Code reçu au ${phone}`} required>
              <input
                id="agent-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={e => {
                  setCode(e.target.value.replace(/\D/g, ''));
                  setError('');
                }}
                placeholder="••••••"
                className={`${inputClass(!!error)} h-16 text-center font-mono text-2xl tracking-[0.4em]`}
              />
            </Field>

            <Button type="submit" size="lg" className="w-full" disabled={isLoading} id="commissariat-login-btn">
              {isLoading ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" aria-hidden="true" />
                  Vérification de l'habilitation…
                </>
              ) : (
                <>
                  Accéder au guichet
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              )}
            </Button>

            <div className="flex items-center justify-between gap-3 text-sm">
              <button
                type="button"
                onClick={() => {
                  setCodeSent(false);
                  setError('');
                }}
                className="min-h-11 font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Changer de numéro
              </button>
              <button
                type="button"
                onClick={() => void sendCode()}
                disabled={isLoading}
                className="min-h-11 font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
              >
                Renvoyer le code
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
