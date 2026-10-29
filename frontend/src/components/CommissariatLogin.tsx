import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, AlertCircle, FileSignature, ShieldCheck, History, BadgeCheck, KeyRound, Eye, EyeOff } from 'lucide-react';
import Logo, { LogoMark, LogoWatermark } from './ui/Logo';
import Button from './ui/Button';
import { Field, inputClass } from './declaration/formKit';
import { commissariat } from '../api/klata';
import { ApiError, enregistrerJetons } from '../api/client';
import { ApiAgent } from '../api/types';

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
  error instanceof ApiError
    ? error.champ('matricule') ?? error.champ('mot_de_passe') ?? error.champ('nouveau') ?? error.message
    : 'Une erreur est survenue.';

interface PasswordInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  invalid: boolean;
}

/** Champ mot de passe avec un bouton pour l'afficher (saisie au guichet, souvent sur mobile) */
function PasswordInput({ id, value, onChange, autoComplete, invalid }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <span className="absolute inset-y-0 left-0 pl-4 flex items-center text-slate-400 pointer-events-none">
        <KeyRound className="w-4 h-4" aria-hidden="true" />
      </span>
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        autoComplete={autoComplete}
        value={value}
        onChange={e => onChange(e.target.value)}
        className={`${inputClass(invalid)} pl-11 pr-12`}
      />
      <button
        type="button"
        onClick={() => setVisible(v => !v)}
        className="absolute inset-y-0 right-0 w-12 flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer"
        aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
        aria-pressed={visible}
      >
        {visible ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
      </button>
    </div>
  );
}

export default function CommissariatLogin({ onLoginSuccess, onBackToHome }: CommissariatLoginProps) {
  const [matricule, setMatricule] = useState('');
  const [password, setPassword] = useState('');
  // Première connexion : le mot de passe donné par KLATA doit être remplacé
  const [provisionalAgent, setProvisionalAgent] = useState<ApiAgent | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matricule.trim() || !password) {
      setError('Saisissez votre matricule et votre mot de passe.');
      document.getElementById(matricule.trim() ? 'agent-password' : 'agent-matricule')?.focus();
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      const profil = await commissariat.connexion(matricule.trim(), password);
      if (profil.mot_de_passe_provisoire) {
        setProvisionalAgent(profil);
        setTimeout(() => document.getElementById('agent-new-password')?.focus(), 50);
      } else {
        onLoginSuccess(profil);
      }
    } catch (erreur) {
      setError(errorText(erreur));
    } finally {
      setIsLoading(false);
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      setError('Le nouveau mot de passe doit contenir au moins 8 caractères.');
      return;
    }
    if (newPassword !== confirmation) {
      setError('Les deux mots de passe ne sont pas identiques.');
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      const profil = await commissariat.changerMotDePasse(password, newPassword);
      setPassword('');
      onLoginSuccess(profil);
    } catch (erreur) {
      setError(errorText(erreur));
    } finally {
      setIsLoading(false);
    }
  };

  const cancelChange = () => {
    // Session ouverte mais guichet fermé tant que le mot de passe est provisoire : on la ferme
    enregistrerJetons(null, 'agent');
    setProvisionalAgent(null);
    setPassword('');
    setNewPassword('');
    setConfirmation('');
    setError('');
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
            <h2 className="text-xl font-semibold text-slate-900">
              {provisionalAgent ? 'Choisissez votre mot de passe' : "Identification de l'agent"}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {provisionalAgent
                ? `${provisionalAgent.grade_libelle} ${provisionalAgent.nom}, remplacez le mot de passe provisoire remis par KLATA. Il vous sera demandé à chaque connexion.`
                : 'Connexion avec votre matricule et le mot de passe remis par KLATA.'}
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

        {!provisionalAgent ? (
          <form onSubmit={login} noValidate className="mt-6 space-y-4">
            <Field id="agent-matricule" label="Matricule" required>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-4 flex items-center text-slate-400 pointer-events-none">
                  <BadgeCheck className="w-4 h-4" aria-hidden="true" />
                </span>
                <input
                  id="agent-matricule"
                  autoComplete="username"
                  autoCapitalize="characters"
                  spellCheck={false}
                  value={matricule}
                  onChange={e => {
                    setMatricule(e.target.value);
                    setError('');
                  }}
                  placeholder="Ex. 552.109"
                  className={`${inputClass(!!error)} pl-11 font-mono text-lg`}
                />
              </div>
            </Field>

            <Field id="agent-password" label="Mot de passe" required>
              <PasswordInput
                id="agent-password"
                autoComplete="current-password"
                value={password}
                onChange={valeur => {
                  setPassword(valeur);
                  setError('');
                }}
                invalid={!!error}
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

            <p className="text-sm text-slate-500">
              Mot de passe oublié ou connexion bloquée : contactez KLATA, qui vous remettra un nouveau mot de passe provisoire.
            </p>
          </form>
        ) : (
          <form onSubmit={changePassword} noValidate className="mt-6 space-y-4">
            <Field id="agent-new-password" label="Nouveau mot de passe" required>
              <PasswordInput
                id="agent-new-password"
                autoComplete="new-password"
                value={newPassword}
                onChange={valeur => {
                  setNewPassword(valeur);
                  setError('');
                }}
                invalid={!!error}
              />
            </Field>
            <p className="-mt-2 text-xs text-slate-500">
              Au moins 8 caractères, pas uniquement des chiffres. Ne le communiquez à personne.
            </p>

            <Field id="agent-new-password-confirm" label="Confirmez le nouveau mot de passe" required>
              <PasswordInput
                id="agent-new-password-confirm"
                autoComplete="new-password"
                value={confirmation}
                onChange={valeur => {
                  setConfirmation(valeur);
                  setError('');
                }}
                invalid={!!error}
              />
            </Field>

            <Button type="submit" size="lg" className="w-full" disabled={isLoading} id="commissariat-change-password-btn">
              {isLoading ? 'Enregistrement…' : 'Enregistrer et accéder au guichet'}
              {!isLoading && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
            </Button>

            <button
              type="button"
              onClick={cancelChange}
              className="min-h-11 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Annuler et revenir à la connexion
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
