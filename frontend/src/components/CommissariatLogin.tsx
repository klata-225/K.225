import React, { useState } from 'react';
import { Lock, Eye, EyeOff, ArrowLeft, ArrowRight, AlertCircle, FileSignature, ShieldCheck, History } from 'lucide-react';
import Logo, { LogoMark, LogoWatermark } from './ui/Logo';
import Button from './ui/Button';
import { Field, inputClass } from './declaration/formKit';

interface AgentInfo {
  name: string;
  matricule: string;
  grade: string;
  station: string;
}

interface CommissariatLoginProps {
  onLoginSuccess: (agent: AgentInfo) => void;
  onBackToHome?: () => void;
}

const GRADES = [
  'Commissaire Principal',
  'Commissaire de Police',
  'Officier de Police',
  'Lieutenant de Police',
  'Sergent-Chef de Police',
  'Sergent de Police',
];

const COMMISSARIATS = [
  '12ème Arrondissement - Cocody (Deux Plateaux)',
  '1er Arrondissement - Plateau (Abidjan Centre)',
  '4ème Arrondissement - Zone 4 (Marcory)',
  '8ème Arrondissement - Cocody (Cité Rouge)',
  '30ème Arrondissement - Yopougon (Attié)',
  "Commissariat de Police de l'Aéroport (Port-Bouët)",
  'Commissariat Central de Bouaké',
  'Commissariat Central de Yamoussoukro',
];

const GUARANTEES = [
  { icon: FileSignature, title: 'Chaque acte est signé', text: "Dépôt et restitution sont horodatés au nom de l'agent de garde." },
  { icon: ShieldCheck, title: 'Fonds bloqués par KLATA', text: 'La récompense ne part qu\'après votre validation au guichet.' },
  { icon: History, title: 'Registre consultable', text: 'Les pièces consignées de votre poste restent accessibles à tout moment.' },
];

const DEMO_AGENTS: AgentInfo[] = [
  { name: 'Koffi Tyson', matricule: '552.109', grade: 'Commissaire de Police', station: '12ème Arrondissement - Cocody (Deux Plateaux)' },
  { name: 'Mariam Diallo', matricule: '604.831', grade: 'Lieutenant de Police', station: '1er Arrondissement - Plateau (Abidjan Centre)' },
];

export default function CommissariatLogin({ onLoginSuccess, onBackToHome }: CommissariatLoginProps) {
  const [matricule, setMatricule] = useState('');
  const [name, setName] = useState('');
  const [grade, setGrade] = useState('Officier de Police');
  const [station, setStation] = useState('12ème Arrondissement - Cocody (Deux Plateaux)');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState<{ field: 'matricule' | 'name' | 'pin'; message: string } | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const signIn = (agent: AgentInfo) => {
    setIsLoading(true);
    // Vérification simulée auprès du réseau de sécurité
    setTimeout(() => {
      setIsLoading(false);
      onLoginSuccess(agent);
    }, 1000);
  };

  const fail = (field: 'matricule' | 'name' | 'pin', message: string) => {
    setError({ field, message });
    document.getElementById(`agent-${field}`)?.focus();
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!matricule.trim()) return fail('matricule', 'Saisissez votre matricule de police.');
    if (!name.trim()) return fail('name', 'Renseignez vos nom et prénoms.');
    if (pin.length < 4) return fail('pin', 'Le code PIN doit comporter au moins 4 chiffres.');

    setError(null);
    signIn({ name: name.trim(), matricule: matricule.trim(), grade, station });
  };

  return (
    <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden animate-fade-in">
      {/* Colonne institutionnelle */}
      <aside className="relative lg:col-span-5 bg-indigo-900 text-white p-6 sm:p-8 lg:p-10 overflow-hidden">
        <LogoWatermark className="hidden lg:block -bottom-10 -right-12" size="w-64 h-64" opacity={0.06} />

        <div className="relative flex items-center justify-between gap-4">
          <Logo tone="dark" />
          <span className="flex h-6 w-9 rounded-sm overflow-hidden shrink-0 ring-1 ring-white/20" aria-label="Côte d'Ivoire">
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
            <p className="mt-1 text-sm text-slate-600">Vos informations apparaîtront sur chaque acte signé.</p>
          </div>
          <LogoMark className="w-9 h-9 shrink-0 lg:hidden" title="KLATA" />
        </div>

        {error && (
          <p className="mt-5 flex items-start gap-2.5 p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-sm animate-shake" role="alert">
            <AlertCircle className="w-5 h-5 shrink-0 text-rose-600" aria-hidden="true" />
            {error.message}
          </p>
        )}

        <form onSubmit={handleLogin} noValidate className="mt-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field id="agent-matricule" label="Matricule" required>
              <input
                id="agent-matricule"
                value={matricule}
                onChange={e => {
                  setMatricule(e.target.value);
                  setError(null);
                }}
                placeholder="552.109"
                autoComplete="off"
                aria-invalid={error?.field === 'matricule'}
                className={`${inputClass(error?.field === 'matricule')} font-mono`}
              />
            </Field>

            <Field id="agent-name" label="Nom et prénoms" required>
              <input
                id="agent-name"
                value={name}
                onChange={e => {
                  setName(e.target.value);
                  setError(null);
                }}
                placeholder="Kouakou Tyson"
                autoComplete="name"
                aria-invalid={error?.field === 'name'}
                className={inputClass(error?.field === 'name')}
              />
            </Field>
          </div>

          <Field id="agent-grade" label="Grade" required>
            <select id="agent-grade" value={grade} onChange={e => setGrade(e.target.value)} className={inputClass()}>
              {GRADES.map(g => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </Field>

          <Field id="agent-station" label="Commissariat d'affectation" required>
            <select id="agent-station" value={station} onChange={e => setStation(e.target.value)} className={inputClass()}>
              {COMMISSARIATS.map(c => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </Field>

          <Field id="agent-pin" label="Code PIN" required hint="4 chiffres minimum. En démonstration, n'importe quel code fonctionne.">
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-4 flex items-center text-slate-400 pointer-events-none">
                <Lock className="w-4 h-4" aria-hidden="true" />
              </span>
              <input
                id="agent-pin"
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                maxLength={8}
                value={pin}
                onChange={e => {
                  setPin(e.target.value);
                  setError(null);
                }}
                placeholder="••••"
                autoComplete="current-password"
                aria-invalid={error?.field === 'pin'}
                className={`${inputClass(error?.field === 'pin')} pl-11 pr-12 tracking-[0.3em]`}
              />
              <button
                type="button"
                onClick={() => setShowPin(v => !v)}
                className="absolute inset-y-0 right-0 px-4 flex items-center text-slate-500 hover:text-slate-900 cursor-pointer"
                aria-label={showPin ? 'Masquer le code' : 'Afficher le code'}
              >
                {showPin ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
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
        </form>

        <div className="mt-8 pt-6 border-t border-slate-200">
          <p className="text-xs font-semibold text-slate-500">Démonstration : entrer avec un profil d'agent</p>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
            {DEMO_AGENTS.map(agent => (
              <button
                key={agent.matricule}
                type="button"
                disabled={isLoading}
                onClick={() => signIn(agent)}
                className="flex items-center justify-between gap-3 p-3 min-h-14 rounded-xl border border-slate-200 text-left hover:border-indigo-300 hover:bg-indigo-50/40 transition-colors cursor-pointer disabled:opacity-60"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-900 truncate">{agent.name}</span>
                  <span className="block text-xs text-slate-500 truncate">
                    {agent.matricule} · {agent.station.split(' - ')[1] ?? agent.station}
                  </span>
                </span>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
