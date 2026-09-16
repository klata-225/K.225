import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Search, ShieldAlert, CreditCard, Gift, PhoneCall, CheckCircle, FilePlus, Coins, ShieldCheck, HeartHandshake } from 'lucide-react';

export default function HowItWorks() {
  const [activeRole, setActiveRole] = useState<'PERDANT' | 'INVENTEUR'>('PERDANT');

  const perdantSteps = [
    {
      icon: <FilePlus className="w-6 h-6 text-rose-500" />,
      title: '1. Déclarez la perte',
      desc: 'Saisissez le type de document et le nom figurant dessus pour lancer la recherche intelligente.',
    },
    {
      icon: <Search className="w-6 h-6 text-rose-500" />,
      title: '2. Matching instantané',
      desc: 'Notre algorithme croise immédiatement vos données avec les déclarations des inventeurs.',
    },
    {
      icon: <CreditCard className="w-6 h-6 text-rose-500" />,
      title: '3. Séquestre de la récompense',
      desc: 'Payez la récompense via Genius Pay. Les fonds sont bloqués en toute sécurité par la plateforme.',
    },
    {
      icon: <PhoneCall className="w-6 h-6 text-rose-500" />,
      title: '4. Validation au commissariat',
      desc: 'Rendez-vous avec le code que la plateforme va vous donner pour une validation au commissariat partenaire afin de récupérer votre pièce.',
    },
    {
      icon: <CheckCircle className="w-6 h-6 text-rose-500" />,
      title: '5. Libération des fonds',
      desc: 'Une fois le code validé par l\'officier au commissariat, cela confirme la restitution et libère instantanément les fonds séquestrés.',
    }
  ];

  const inventeurSteps = [
    {
      icon: <Search className="w-6 h-6 text-emerald-500" />,
      title: '1. Déclarez la découverte',
      desc: 'Indiquez le nom visible, le type de pièce et le lieu de découverte pour aider le propriétaire.',
    },
    {
      icon: <Coins className="w-6 h-6 text-emerald-500" />,
      title: '2. Activez l\'annonce',
      desc: 'Réglez un droit forfaitaire de 100 FCFA. Ce paiement unique permet d\'activer toutes vos découvertes.',
    },
    {
      icon: <ShieldCheck className="w-6 h-6 text-emerald-500" />,
      title: '3. Mise en relation',
      desc: 'Dès qu\'un propriétaire réclame la pièce et séquestre les fonds, vous êtes notifié pour échanger.',
    },
    {
      icon: <HeartHandshake className="w-6 h-6 text-emerald-500" />,
      title: '4. Validation au commissariat',
      desc: 'Rendez-vous avec le code que la plateforme va donner pour une validation au commissariat, ce qui libérera les fonds.',
    },
    {
      icon: <Gift className="w-6 h-6 text-emerald-500" />,
      title: '5. Encaissez la récompense',
      desc: 'La validation officielle par l\'officier de police à l\'aide du code de dépôt libère automatiquement vos gains vers votre compte.',
    }
  ];

  const currentSteps = activeRole === 'PERDANT' ? perdantSteps : inventeurSteps;

  return (
    <section className="py-16 bg-slate-50 border-y border-slate-100" id="how-it-works-section">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <h2 className="text-3xl font-black text-slate-900 tracking-tight">
            Comment fonctionne <span className="text-indigo-600">KLATA ?</span>
          </h2>
          <p className="text-slate-600 font-medium">
            Une interface simple pensée pour une sécurité absolue et des interactions physiques cordiales.
          </p>

          {/* Role Switcher */}
          <div className="inline-flex p-1 bg-slate-200/60 rounded-2xl border border-slate-200 max-w-full">
            <button
              onClick={() => setActiveRole('PERDANT')}
              className={`px-3 sm:px-6 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${
                activeRole === 'PERDANT'
                  ? 'bg-white text-rose-600 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              id="role-switch-perdant"
            >
              <span className="hidden xs:inline">J'ai perdu un document</span>
              <span className="xs:hidden">J'ai perdu</span>
            </button>
            <button
              onClick={() => setActiveRole('INVENTEUR')}
              className={`px-3 sm:px-6 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${
                activeRole === 'INVENTEUR'
                  ? 'bg-white text-emerald-600 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              id="role-switch-inventeur"
            >
              <span className="hidden xs:inline">J'ai trouvé un document</span>
              <span className="xs:hidden">J'ai trouvé</span>
            </button>
          </div>
        </div>

        {/* Steps Grid */}
        <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6 relative" id="steps-container">
          {currentSteps.map((step, idx) => (
            <div
              key={idx}
              className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
            >
              <div className="space-y-4">
                <div className={`p-3 rounded-xl inline-block ${
                  activeRole === 'PERDANT' ? 'bg-rose-50' : 'bg-emerald-50'
                }`}>
                  {step.icon}
                </div>
                <h4 className="font-bold text-slate-800 text-sm leading-snug">{step.title}</h4>
                <p className="text-xs text-slate-500 leading-relaxed">{step.desc}</p>
              </div>

              {idx < 4 && (
                <div className="hidden lg:block absolute top-1/2 -translate-y-1/2 right-0 w-4 h-4 text-slate-300">
                  {/* Just representing visual connector through margins/flex */}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Visual Notice */}
        <div className="mt-10 p-4 bg-indigo-50 border border-indigo-100 rounded-2xl flex flex-col sm:flex-row items-center gap-3 max-w-4xl mx-auto">
          <div className="p-2 bg-indigo-100 text-indigo-700 rounded-lg shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <p className="text-xs text-indigo-800 text-center sm:text-left font-medium">
            <strong>Garantie Anti-Arnaque :</strong> L'inventeur ne reçoit jamais la récompense avant que le perdant ait physiquement validé avoir récupéré son document authentique. De même, le perdant ne peut pas récupérer sa pièce sans fournir le code de libération.
          </p>
        </div>

      </div>
    </section>
  );
}
