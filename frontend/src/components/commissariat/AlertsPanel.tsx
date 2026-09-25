import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Plus, X, Check } from 'lucide-react';
import Button from '../ui/Button';
import { Field, inputClass } from '../declaration/formKit';
import { AlertActions, Severity, UrgentRequest } from './alerts';

interface AlertsPanelProps {
  alerts: UrgentRequest[];
  actions: AlertActions;
  /** `dark` pour la barre latérale bleu marine */
  tone?: 'dark' | 'light';
}

const SEVERITY_DOT: Record<Severity, string> = {
  CRITIQUE: 'bg-rose-500',
  HAUTE: 'bg-amber-500',
  MOYENNE: 'bg-slate-300',
};

export default function AlertsPanel({ alerts, actions, tone = 'dark' }: AlertsPanelProps) {
  const isDark = tone === 'dark';
  const [showForm, setShowForm] = useState(false);
  const [doc, setDoc] = useState('Passeport');
  const [owner, setOwner] = useState('');
  const [reason, setReason] = useState('');
  const [severity, setSeverity] = useState<Severity>('HAUTE');
  const [stolen, setStolen] = useState(false);

  const open = alerts.filter(a => a.status !== 'Localisé');

  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const markFound = async (id: string) => {
    setError('');
    try {
      await actions.onMarkFound(id);
    } catch (erreur) {
      setError(erreur instanceof Error ? erreur.message : 'Action impossible.');
    }
  };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!owner.trim() || !reason.trim()) return;
    setIsSaving(true);
    setError('');
    try {
      await actions.onCreate({ documentType: doc, ownerName: owner.trim(), reason: reason.trim(), severity, stolen });
      setStolen(false);
      setOwner('');
      setReason('');
      setShowForm(false);
    } catch (erreur) {
      setError(erreur instanceof Error ? erreur.message : "L'alerte n'a pas pu être créée.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className={isDark ? '' : 'p-5 bg-white border border-slate-200 rounded-3xl'}>
      <div className={`flex items-center justify-between gap-2 ${isDark ? 'px-3' : ''}`}>
        <h2 className={`text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-indigo-100/50' : 'text-slate-500'}`}>
          Pièces recherchées
        </h2>
        <button
          type="button"
          onClick={() => setShowForm(true)}
          className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
            isDark ? 'text-indigo-100/70 hover:text-white hover:bg-white/10' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
          aria-label="Signaler une urgence"
          title="Signaler une urgence"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      {error && (
        <p className={`mt-2 text-xs ${isDark ? 'px-3 text-rose-200' : 'text-rose-700'}`} role="alert">
          {error}
        </p>
      )}

      <ul className="mt-2">
        {open.slice(0, 4).map(a => (
          <li key={a.id} className={`flex items-start gap-2.5 py-2 pl-3 pr-1 rounded-xl ${isDark ? 'hover:bg-white/5' : 'hover:bg-slate-50'}`}>
            <span className={`w-2 h-2 mt-2 rounded-full shrink-0 ${SEVERITY_DOT[a.severity]}`} aria-label={a.severity} />
            <div className="min-w-0 flex-1">
              <p className={`text-sm truncate ${isDark ? 'text-white' : 'text-slate-900 font-medium'}`}>{a.ownerName}</p>
              <p className={`text-xs truncate ${isDark ? 'text-indigo-100/60' : 'text-slate-600'}`}>{a.documentType}</p>
              <p className={`text-xs leading-snug ${isDark ? 'text-indigo-100/45' : 'text-slate-500'}`}>{a.urgencyReason}</p>
            </div>
            <button
              type="button"
              onClick={() => markFound(a.id)}
              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                isDark ? 'text-emerald-300 hover:bg-emerald-400/15' : 'border border-emerald-200 text-emerald-700 hover:bg-emerald-700 hover:text-white'
              }`}
              aria-label={`Marquer la pièce de ${a.ownerName} comme retrouvée`}
              title="Pièce retrouvée"
            >
              <Check className="w-4 h-4" />
            </button>
          </li>
        ))}

        {open.length === 0 && (
          <li className={`px-3 py-2 text-sm ${isDark ? 'text-indigo-100/60' : 'text-slate-600'}`}>Aucune alerte en cours.</li>
        )}
      </ul>

      <AnimatePresence>
        {showForm && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4" onClick={() => setShowForm(false)}>
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="alert-form-title"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              onClick={e => e.stopPropagation()}
              className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-left"
            >
              <div className="flex items-start justify-between gap-4">
                <h2 id="alert-form-title" className="text-xl font-semibold text-slate-900">
                  Signaler une urgence
                </h2>
                <button type="button" onClick={() => setShowForm(false)} className="p-2 -mr-2 text-slate-500 hover:text-slate-900 cursor-pointer" aria-label="Fermer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={create} className="mt-6 space-y-4">
                <Field id="alert-doc" label="Document" required>
                  <select id="alert-doc" value={doc} onChange={e => setDoc(e.target.value)} className={inputClass()}>
                    {['Passeport', "Carte d'identité", 'Permis de conduire', 'Carte CMU', "Diplôme d'État", 'Carte bancaire'].map(d => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field id="alert-owner" label="Nom du propriétaire" required>
                  <input id="alert-owner" value={owner} onChange={e => setOwner(e.target.value)} placeholder="Kouamé Konan Yao" className={inputClass()} />
                </Field>

                <Field id="alert-reason" label="Pourquoi est-ce urgent ?" required>
                  <input id="alert-reason" value={reason} onChange={e => setReason(e.target.value)} placeholder="Voyage médical le 21 juillet" className={inputClass()} />
                </Field>

                <fieldset>
                  <legend className="text-sm font-medium text-slate-800 mb-2">Priorité</legend>
                  <div className="grid grid-cols-3 gap-2">
                    {(['CRITIQUE', 'HAUTE', 'MOYENNE'] as Severity[]).map(s => (
                      <button
                        key={s}
                        type="button"
                        role="radio"
                        aria-checked={severity === s}
                        onClick={() => setSeverity(s)}
                        className={`min-h-12 rounded-xl border text-sm font-semibold cursor-pointer transition-colors ${
                          severity === s ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {s.charAt(0) + s.slice(1).toLowerCase()}
                      </button>
                    ))}
                  </div>
                </fieldset>

                <label className="flex items-start gap-3 p-3 bg-slate-50 rounded-xl cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stolen}
                    onChange={e => setStolen(e.target.checked)}
                    className="w-5 h-5 mt-0.5 accent-indigo-600"
                  />
                  <span className="text-sm text-slate-800">
                    Pièce déclarée volée : si elle est déposée dans un poste, le dossier sera bloqué en litige.
                  </span>
                </label>

                <Button type="submit" size="lg" className="w-full" disabled={isSaving}>
                  Publier l'alerte
                </Button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </section>
  );
}
