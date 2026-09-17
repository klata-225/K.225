import React from 'react';
import { LayoutGrid, Archive, Inbox, PackageCheck, LogOut } from 'lucide-react';
import Logo, { LogoMark } from '../ui/Logo';

export type CommissariatTab = 'dashboard' | 'register' | 'depot' | 'workflow';

interface CommissariatShellProps {
  tab: CommissariatTab;
  onTabChange: (tab: CommissariatTab) => void;
  agent: { name: string; grade: string; station: string; matricule: string };
  onLogout: () => void;
  children: React.ReactNode;
  /** Panneaux affichés sous la navigation (alertes, postes partenaires) */
  panels?: React.ReactNode;
}

const NAV: { id: CommissariatTab; label: string; short: string; icon: React.ElementType }[] = [
  { id: 'dashboard', label: 'Dashboard', short: 'Dashboard', icon: LayoutGrid },
  { id: 'register', label: 'Registre des pièces', short: 'Registre', icon: Archive },
  { id: 'depot', label: 'Enregistrer un dépôt', short: 'Dépôt', icon: Inbox },
  { id: 'workflow', label: 'Remettre une pièce', short: 'Remise', icon: PackageCheck },
];

const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(p => p[0]?.toUpperCase())
    .join('');

export default function CommissariatShell({ tab, onTabChange, agent, onLogout, children, panels }: CommissariatShellProps) {
  const current = NAV.find(n => n.id === tab) ?? NAV[0];

  return (
    <div className="bg-slate-50 flex">
      {/* Barre latérale : hauteur d'écran, défilement propre */}
      <aside className="hidden lg:flex w-72 shrink-0 flex-col bg-indigo-900 text-white sticky top-0 h-screen">
        <div className="px-5 pt-4 pb-2 shrink-0">
          <Logo tone="dark" />
        </div>

        {/* Zone défilante : navigation + panneaux */}
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-3 pb-4 space-y-5">
          <nav className="space-y-0.5 pt-1" aria-label="Espace commissariat">
            {NAV.map(({ id, label, icon: Icon }) => {
              const isActive = id === tab;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onTabChange(id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center gap-3 min-h-11 px-3 rounded-xl text-sm font-medium cursor-pointer transition-colors ${
                    isActive ? 'bg-white/10 text-white' : 'text-indigo-100/70 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                  {label}
                </button>
              );
            })}
          </nav>

          {panels && <div className="border-t border-white/10 pt-3">{panels}</div>}
        </div>

        {/* Pied de barre, toujours visible */}
        <div className="shrink-0 border-t border-white/10 p-3">
          <div className="flex items-center gap-3 px-2 py-2">
            <span className="w-9 h-9 rounded-full bg-accent-700 text-white flex items-center justify-center text-sm font-semibold shrink-0" aria-hidden="true">
              {initials(agent.name)}
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">{agent.name}</p>
              <p className="text-xs text-indigo-100/70 truncate">{agent.grade}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="mt-1 w-full flex items-center gap-3 min-h-11 px-3 rounded-xl text-sm font-medium text-indigo-100/70 hover:text-white hover:bg-white/5 cursor-pointer transition-colors"
          >
            <LogOut className="w-5 h-5 shrink-0" aria-hidden="true" />
            Déconnexion
          </button>
        </div>
      </aside>

      {/* Contenu */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* En-tête mobile */}
        <header className="lg:hidden flex items-center justify-between gap-3 px-4 py-3 bg-indigo-900 text-white">
          <span className="flex items-center gap-2.5 min-w-0">
            <LogoMark className="w-8 h-8 shrink-0" primary="#FFFFFF" accent="#EE7D4A" title="KLATA" />
            <span className="min-w-0">
              <span className="block text-base font-semibold truncate">{agent.station}</span>
              <span className="block text-xs text-indigo-100/70 truncate">{agent.name}</span>
            </span>
          </span>
          <button type="button" onClick={onLogout} className="p-2.5 -mr-2 text-indigo-100 hover:text-white cursor-pointer" aria-label="Déconnexion">
            <LogOut className="w-5 h-5" />
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-8">
          <div className="hidden lg:block mb-6">
            <p className="text-sm font-semibold text-accent-700">{current.label}</p>
            <h1 className="mt-1 font-display text-3xl xl:text-4xl font-semibold text-slate-900 tracking-tight">{agent.station}</h1>
          </div>
          {children}
        </main>
      </div>

      {/* Navigation mobile */}
      <nav className="lg:hidden fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 bg-white border-t border-slate-200 pb-[env(safe-area-inset-bottom)]" aria-label="Espace commissariat">
        {NAV.map(({ id, short, icon: Icon }) => {
          const isActive = id === tab;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onTabChange(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-1 min-h-16 text-xs font-medium cursor-pointer ${
                isActive ? 'text-indigo-600' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              {short}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
