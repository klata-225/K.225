import React, { useState } from 'react';
import { LogIn, LogOut, Menu, X, User as UserIcon, Lock, ChevronDown } from 'lucide-react';
import { User, Role } from '../types';
import Logo from './ui/Logo';

interface NavbarProps {
  currentUser: User | null;
  onLogout: () => void;
  onTriggerAuth: (role: Role) => void;
  activeSection: string;
  setActiveSection: (section: string) => void;
  pendingDemandesCount?: number;
  pendingEscrowAmount?: number;
}

export default function Navbar({
  currentUser,
  onLogout,
  onTriggerAuth,
  activeSection,
  setActiveSection,
  pendingDemandesCount = 0,
  pendingEscrowAmount = 0,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [spaceMenuOpen, setSpaceMenuOpen] = useState(false);

  const menuItems = currentUser?.role === 'INVENTEUR'
    ? [
        { id: 'dashboard', label: 'Tableau de bord' }
      ]
    : currentUser?.role === 'PERDANT'
    ? [
        { id: 'loser-dashboard', label: 'Suivi de mes pièces' },
        { id: 'declare-lost', label: 'Déclarer une perte' }
      ]
    : [
        { id: 'home', label: 'Accueil' },
        { id: 'how-it-works', label: 'Comment ça marche' },
        { id: 'pricing', label: 'Tarifs' },
        { id: 'declare-lost', label: "J'ai perdu un document" }
      ];

  return (
    <nav className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-100" id="main-navbar">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16">
          {/* Logo Brand */}
          <div className="flex items-center">
            <button
              onClick={() => {
                if (currentUser?.role === 'INVENTEUR') {
                  setActiveSection('dashboard');
                } else if (currentUser?.role === 'PERDANT') {
                  setActiveSection('loser-dashboard');
                } else {
                  setActiveSection('home');
                }
              }}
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
                {item.id === 'dashboard' && pendingDemandesCount > 0 && (
                  <span className="flex h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white animate-pulse"></span>
                )}
              </button>
            ))}
          </div>

          {/* User Auth Info Section */}
          <div className="hidden md:flex items-center gap-4">
            {currentUser ? (
              <div className="flex items-center gap-3">
                {/* Betclic-style Escrow Wallet Pill */}
                {(currentUser.role === 'INVENTEUR' || currentUser.role === 'PERDANT') && (
                  <div 
                    onClick={() => {
                      const el = document.getElementById(
                        currentUser.role === 'INVENTEUR'
                          ? 'transaction-history-section'
                          : 'loser-dashboard-container'
                      );
                      if (el) {
                        el.scrollIntoView({ behavior: 'smooth' });
                      }
                    }}
                    className="flex items-center gap-2 px-3 py-1.5 bg-[#FF0000] hover:bg-[#D60000] active:scale-95 text-white rounded-full shadow-md shadow-red-100 cursor-pointer transition-all select-none border-2 border-white font-sans"
                    title={
                      currentUser.role === 'INVENTEUR'
                        ? "Votre solde en séquestre (Fonds sécurisés Klata)"
                        : "Vos fonds sous séquestre sécurisé Klata"
                    }
                  >
                    <div className="w-5 h-5 rounded-full bg-white flex items-center justify-center text-[#FF0000]">
                      <Lock className="w-3 h-3 stroke-[3]" />
                    </div>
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
                    <span className={`inline-block text-[10px] font-extrabold px-1.5 py-0.5 rounded mt-0.5 ${
                      currentUser.role === 'PERDANT'
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-emerald-100 text-emerald-700'
                    }`}>
                      {currentUser.role === 'PERDANT' ? 'PERDANT' : 'INVENTEUR'}
                    </span>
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
                      { role: 'PERDANT', title: "J'ai perdu un document", desc: 'Suivre mes déclarations et restitutions', id: 'nav-auth-perdant-btn', tone: 'bg-accent-50 text-accent-700' },
                      { role: 'INVENTEUR', title: "J'ai trouvé un document", desc: 'Publier une découverte, suivre mes gains', id: 'nav-auth-inventeur-btn', tone: 'bg-emerald-50 text-emerald-700' },
                    ] as const).map(item => (
                      <button
                        key={item.role}
                        role="menuitem"
                        onClick={() => {
                          setSpaceMenuOpen(false);
                          onTriggerAuth(item.role);
                        }}
                        className="w-full flex items-start gap-3 p-3 rounded-xl text-left hover:bg-slate-50 cursor-pointer"
                        id={item.id}
                      >
                        <span className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${item.tone}`}>
                          <UserIcon className="w-4 h-4" aria-hidden="true" />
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
            {(currentUser?.role === 'INVENTEUR' || currentUser?.role === 'PERDANT') && (
              <div 
                onClick={() => {
                  const el = document.getElementById(
                    currentUser.role === 'INVENTEUR'
                      ? 'transaction-history-section'
                      : 'loser-dashboard-container'
                  );
                  if (el) {
                    el.scrollIntoView({ behavior: 'smooth' });
                  }
                }}
                className="flex items-center gap-1.5 px-2.5 py-1 bg-[#FF0000] active:scale-95 text-white rounded-full shadow-md cursor-pointer transition-all select-none border border-white font-sans"
              >
                <div className="w-4 h-4 rounded-full bg-white flex items-center justify-center text-[#FF0000]">
                  <Lock className="w-2.5 h-2.5 stroke-[3]" />
                </div>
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
              {item.id === 'dashboard' && pendingDemandesCount > 0 && (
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
                  <span className={`ml-auto text-xs font-bold px-2 py-0.5 rounded ${
                    currentUser.role === 'PERDANT' 
                      ? 'bg-rose-100 text-rose-700' 
                      : 'bg-emerald-100 text-emerald-700'
                  }`}>
                    {currentUser.role}
                  </span>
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
                      onTriggerAuth('PERDANT');
                      setMobileMenuOpen(false);
                    }}
                    className="w-full py-2.5 px-3 bg-accent-50 text-accent-800 font-semibold rounded-xl text-center text-sm"
                  >
                    Espace Perdant
                  </button>
                  <button
                    onClick={() => {
                      onTriggerAuth('INVENTEUR');
                      setMobileMenuOpen(false);
                    }}
                    className="w-full py-2.5 px-3 bg-indigo-600 text-white font-semibold rounded-xl text-center text-sm"
                  >
                    Espace Inventeur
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
