import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Phone } from 'lucide-react';
import { PoliceStation } from './stations';

const initials = (nom: string) => nom.replace(/[^0-9]/g, '').slice(0, 2) || nom.slice(0, 2);

interface StationsRailProps {
  /** `dark` pour la barre latérale bleu marine, `light` pour le contenu */
  tone?: 'dark' | 'light';
  /** Postes partenaires, fournis par l'API */
  stations: PoliceStation[];
}

export default function StationsRail({ tone = 'dark', stations }: StationsRailProps) {
  const [open, setOpen] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const isDark = tone === 'dark';
  // Dans la barre latérale, on n'affiche que les premiers postes pour éviter un défilement
  const visible = isDark && !showAll ? stations.slice(0, 3) : stations;

  return (
    <section className={isDark ? '' : 'p-5 bg-white border border-slate-200 rounded-3xl'}>
      <h2 className={`text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-indigo-100/50 px-3' : 'text-slate-500'}`}>
        Postes partenaires
      </h2>

      <ul className="mt-2">
        {visible.map(st => {
          const isOpen = open === st.id;
          return (
            <li key={st.id}>
              <div className={`flex items-center gap-2 pr-1 rounded-xl ${isDark ? 'hover:bg-white/5' : 'hover:bg-slate-50'}`}>
                <button
                  type="button"
                  onClick={() => setOpen(isOpen ? null : st.id)}
                  aria-expanded={isOpen}
                  className="flex items-center gap-3 flex-1 min-w-0 py-2 pl-3 text-left cursor-pointer"
                >
                  <span className="relative shrink-0">
                    <span
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold ${
                        isDark ? 'bg-white/10 text-white' : 'bg-indigo-50 text-indigo-700'
                      }`}
                      aria-hidden="true"
                    >
                      {initials(st.nom)}
                    </span>
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 ${isDark ? 'border-indigo-900' : 'border-white'} ${
                        st.ouvert ? 'bg-emerald-400' : 'bg-slate-400'
                      }`}
                      aria-label={st.ouvert ? 'Ouvert' : 'Fermé'}
                    />
                  </span>
                  <span className="min-w-0">
                    <span className={`block text-sm truncate ${isDark ? 'text-white' : 'text-slate-900 font-medium'}`}>{st.nom}</span>
                    <span className={`block text-xs truncate ${isDark ? 'text-indigo-100/60' : 'text-slate-500'}`}>{st.commune}</span>
                  </span>
                </button>
                <a
                  href={`tel:${st.telephone.replace(/\s/g, '')}`}
                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                    isDark ? 'text-indigo-100/60 hover:text-white hover:bg-white/10' : 'text-slate-500 hover:text-indigo-600 hover:bg-indigo-50'
                  }`}
                  aria-label={`Appeler ${st.nom}`}
                >
                  <Phone className="w-4 h-4" aria-hidden="true" />
                </a>
              </div>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <div className={`pl-14 pr-3 pb-3 space-y-0.5 text-xs ${isDark ? 'text-indigo-100/70' : 'text-slate-600'}`}>
                      <p>{st.horairesSemaine} · semaine</p>
                      <p>{st.horairesWeekEnd} · week-end</p>
                      <p>{st.adresse}</p>
                      <p className="font-mono">{st.telephone}</p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </li>
          );
        })}
      </ul>

      {isDark && stations.length > 3 && (
        <button
          type="button"
          onClick={() => setShowAll(v => !v)}
          className="mt-1 w-full min-h-10 px-3 text-left text-xs font-medium text-indigo-100/60 hover:text-white cursor-pointer"
        >
          {showAll ? 'Réduire la liste' : `Voir les ${stations.length - 3} autres postes`}
        </button>
      )}
    </section>
  );
}
