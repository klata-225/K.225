import React, { useState } from 'react';
import { LogIn, LogOut, Menu, X, UserPlus, Coins, ChevronDown, Bell } from 'lucide-react';
import { User } from '../types';
import Logo from './ui/Logo';

interface NavbarProps {
  currentUser: User | null;
  onLogout: () => void;
  /** Ouvre l'authentification : connexion ou inscription */
  onTriggerAuth: (mode?: 'login' | 'register') => void;
  activeSection: string;
  setActiveSection: (section: string) => void;
  pendingDemandesCount?: number;
  pendingEscrowAmount?: number;
  /** Notifications non lues (cloche) */
  unreadNotifications?: number;
}

/** Cloche des notifications, avec le nombre de non lues */
function NotificationBell({ count, onClick }: { count: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="relative p-2 min-h-10 min-w-10 flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-lg cursor-pointer"
      aria-label={count > 0 ? `Notifications, ${count} non lue${count > 1 ? 's' : ''}` : 'Notifications'}
      id="nav-notifications-btn"
    >
      <Bell className="w-5 h-5" aria-hidden="true" />
      {count > 0 && (
        <span className="absolute top-1 right-1 min-w-4 h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-semibold flex items-center justify-center">
          {count > 9 ? '9+' : count}
        </span>
      )}
    </button>
  );
}

export default function Navbar({
  currentUser,
  onLogout,
  onTriggerAuth,
  activeSection,
  setActiveSection,
  pendingDemandesCount = 0,
  pendingEscrowAmount = 0,
  unreadNotifications = 0,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [spaceMenuOpen, setSpaceMenuOpen] = useState(false);

  const menuItems = currentUser
    ? [
        { id: 'space', label: 'Mon espace' },
        { id: 'declare-lost', label: "J'ai perdu un document" },
        { id: 'declare-found', label: "J'ai trouvé un document" },
        ...(currentUser.isStaff ? [{ id: 'supervision', label: 'Supervision' }] : []),
      ]
    : [
        { id: 'home', label: 'Accueil' },
        { id: 'how-it-works', label: 'Comment ça marche' },
        { id: 'pricing', label: 'Tarifs' },
        { id: 'about', label: 'À propos' },
        { id: 'declare-lost', label: "J'ai perdu un document" }
      ];

  return (
    <nav className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-100" id="main-navbar">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16">
          {/* Logo Brand */}
          <div className="flex items-center">
            <button
              onClick={() => setActiveSection(currentUser ? 'space' : 'home')}
              className="flex items-center gap-2.5 cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-500"
              aria-label="KLATA, retour à l'accueil"
              id="brand-logo-btn"
            >
              <Logo size="lg" />
            </button>
          </div>

          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center space-x-1">
            {menuItems.map((item) => (
              <button
                key={item.id}
                onClick={() => setActiveSection(item.id)}
                className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeSection === item.id
                    ? 'text-indigo-600 bg-indigo-50'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
                id={`nav-${item.id}`}
              >
                <span>{item.label}</span>
                {item.id === 'space' && pendingDemandesCount > 0 && (
                  <span className="flex h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white animate-pulse"></span>
                )}
              </button>
            ))}
          </div>

          {/* User Auth Info Section */}
          <div className="hidden md:flex items-center gap-4">
            {currentUser ? (
              <div className="flex items-center gap-3">
                <NotificationBell count={unreadNotifications} onClick={() => setActiveSection('space-notifications')} />
                {/* Betclic-style Escrow Wallet Pill */}
                {pendingEscrowAmount > 0 && (
                  <div
                    onClick={() => setActiveSection('space-wallet')}
                    className="flex items-center gap-2 px-3 min-h-10 bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white rounded-full cursor-pointer transition-all select-none"
                    title="Votre argent en séquestre chez KLATA"
                  >
                    <Coins className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="text-xs font-black tracking-wide font-mono whitespace-nowrap">
                      {pendingEscrowAmount.toLocaleString('fr-FR')} F
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-50 rounded-xl border border-slate-100">
                  <img
                    src={currentUser.avatarUrl || 'https://api.dicebear.com/7.x/bottts/svg?seed=user'}
                    alt="avatar"
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-full bg-indigo-100 border border-slate-200"
                  />
                  <div className="text-left">
                    <p className="text-xs font-bold text-slate-800 leading-none">{currentUser.fullName}</p>
                    <span className="block text-[10px] font-mono text-slate-500 mt-0.5">{currentUser.phone}</span>
                  </div>
                </div>
                <button
                  onClick={onLogout}
                  className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                  title="Se déconnecter"
                  id="logout-btn"
                >
                  <LogOut className="w-5 h-5" />
                </button>
              </div>
            ) : (
              <div
                className="relative"
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) setSpaceMenuOpen(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setSpaceMenuOpen(false);
                }}
              >
                <button
                  onClick={() => setSpaceMenuOpen(open => !open)}
                  aria-haspopup="menu"
                  aria-expanded={spaceMenuOpen}
                  className="flex items-center gap-2 min-h-10 px-4 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-all shadow-sm cursor-pointer"
                  id="nav-auth-menu-btn"
                >
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                  Mon espace
                  <ChevronDown className={`w-4 h-4 transition-transform ${spaceMenuOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>

                {spaceMenuOpen && (
                  <div role="menu" className="absolute right-0 mt-2 w-72 p-2 bg-white border border-slate-200 rounded-2xl shadow-xl shadow-indigo-900/10 animate-scale-in origin-top-right">
                    {([
                      { mode: 'login', icon: LogIn, title: 'Se connecter', desc: 'J’ai déjà un compte KLATA', id: 'nav-auth-login-btn', tone: 'bg-indigo-50 text-indigo-600' },
                      { mode: 'register', icon: UserPlus, title: 'S’inscrire', desc: 'Créer un compte en deux minutes', id: 'nav-auth-register-btn', tone: 'bg-accent-50 text-accent-700' },
                    ] as const).map(item => (
                      <button
                        key={item.mode}
                        role="menuitem"
                        onClick={() => {
                          setSpaceMenuOpen(false);
                          onTriggerAuth(item.mode);
                        }}
                        className="w-full flex items-start gap-3 p-3 rounded-xl text-left hover:bg-slate-50 cursor-pointer"
                        id={item.id}
                      >
                        <span className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${item.tone}`}>
                          <item.icon className="w-4 h-4" aria-hidden="true" />
                        </span>
                        <span>
                          <span className="block text-sm font-semibold text-slate-900">{item.title}</span>
                          <span className="block text-xs text-slate-500">{item.desc}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Mobile Menu Button */}
          <div className="flex items-center md:hidden gap-2">
            {currentUser && (
              <NotificationBell count={unreadNotifications} onClick={() => setActiveSection('space-notifications')} />
            )}
            {pendingEscrowAmount > 0 && (
              <div
                onClick={() => setActiveSection('space-wallet')}
                className="flex items-center gap-1.5 px-2.5 min-h-9 bg-emerald-700 active:scale-95 text-white rounded-full cursor-pointer transition-all select-none"
              >
                <Coins className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="text-xs font-black tracking-wide font-mono whitespace-nowrap">
                  {pendingEscrowAmount.toLocaleString('fr-FR')} F
                </span>
              </div>
            )}

            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 text-slate-600 hover:bg-slate-50 rounded-lg transition-colors"
              id="mobile-menu-toggle"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu panel */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-white border-b border-slate-100 px-4 pt-2 pb-4 space-y-2">
          {menuItems.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                setActiveSection(item.id);
                setMobileMenuOpen(false);
              }}
              className={`flex items-center justify-between w-full text-left px-4 py-2.5 rounded-xl text-base font-semibold transition-all ${
                activeSection === item.id
                  ? 'text-indigo-600 bg-indigo-50'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span>{item.label}</span>
              {item.id === 'space' && pendingDemandesCount > 0 && (
                <span className="bg-rose-500 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                  {pendingDemandesCount}
                </span>
              )}
            </button>
          ))}

          <div className="pt-4 border-t border-slate-100">
            {currentUser ? (
              <div className="space-y-3">
                <div className="flex items-center gap-3 px-4 py-2 bg-slate-50 rounded-xl">
                  <img
                    src={currentUser.avatarUrl || 'https://api.dicebear.com/7.x/bottts/svg?seed=user'}
                    alt="avatar"
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full bg-indigo-100"
                  />
                  <div>
                    <p className="text-sm font-bold text-slate-800">{currentUser.fullName}</p>
                    <p className="text-xs text-slate-500">{currentUser.phone}</p>
                  </div>

                </div>
                <button
                  onClick={() => {
                    onLogout();
                    setMobileMenuOpen(false);
                  }}
                  className="flex items-center justify-center gap-2 w-full px-4 py-2.5 text-slate-600 hover:bg-rose-50 hover:text-rose-600 rounded-xl transition-all font-semibold"
                >
                  <LogOut className="w-5 h-5" />
                  Se déconnecter
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => {
                      onTriggerAuth('login');
                      setMobileMenuOpen(false);
                    }}
                    id="mobile-auth-login-btn"
                    className="w-full min-h-11 py-2.5 px-3 bg-slate-100 text-slate-800 font-semibold rounded-xl text-center text-sm"
                  >
                    Se connecter
                  </button>
                  <button
                    onClick={() => {
                      onTriggerAuth('register');
                      setMobileMenuOpen(false);
                    }}
                    id="mobile-auth-register-btn"
                    className="w-full min-h-11 py-2.5 px-3 bg-indigo-600 text-white font-semibold rounded-xl text-center text-sm"
                  >
                    S’inscrire
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </nav>
  );
}
