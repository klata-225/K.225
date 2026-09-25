import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ClipboardCheck, X } from 'lucide-react';
import Button from '../ui/Button';
import { commissariat } from '../../api/klata';
import { ApiInventaire } from '../../api/types';
import { DepositRecord } from './register';

interface InventoryPanelProps {
  /** Registre du poste : seules les pièces en garde sont à contrôler */
  deposits: DepositRecord[];
}

const date = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('fr-FR') : '');

/** Inventaire du coffre : l'agent coche les pièces réellement présentes. */
export default function InventoryPanel({ deposits }: InventoryPanelProps) {
  const enGarde = deposits.filter(d => d.status === 'en_garde');
  const [open, setOpen] = useState(false);
  const [presents, setPresents] = useState<Set<string>>(new Set());
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [last, setLast] = useState<ApiInventaire | null>(null);

  useEffect(() => {
    commissariat
      .inventaires()
      .then(liste => setLast(liste[0] ?? null))
      .catch(() => undefined);
  }, []);

  const start = () => {
    setPresents(new Set());
    setComment('');
    setError('');
    setOpen(true);
  };

  const toggle = (id: string) =>
    setPresents(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const submit = async () => {
    setSaving(true);
    setError('');
    try {
      const resultat = await commissariat.faireInventaire([...presents].map(Number), comment.trim());
      setLast({ ...resultat, date: new Date().toISOString() });
      setOpen(false);
    } catch (erreur) {
      setError(erreur instanceof Error ? erreur.message : "L'inventaire n'a pas pu être enregistré.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="mb-4 flex flex-wrap items-center justify-between gap-3 p-4 bg-white border border-slate-200 rounded-2xl">
      <p className="text-sm text-slate-700">
        {last
          ? last.conforme
            ? `Dernier inventaire le ${date(last.date)} : conforme.`
            : `Dernier inventaire le ${date(last.date)} : ${last.manquants.length} pièce(s) manquante(s), KLATA est prévenu.`
          : "Aucun inventaire enregistré. Contrôlez le coffre au moins une fois par mois."}
      </p>
      <Button variant="secondary" onClick={start} id="inventory-start">
        <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
        Faire l'inventaire
      </Button>

      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center sm:p-4" onClick={() => !saving && setOpen(false)}>
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="inventory-title"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              onClick={e => e.stopPropagation()}
              className="w-full sm:max-w-lg max-h-[90vh] flex flex-col bg-white rounded-t-3xl sm:rounded-3xl"
            >
              <div className="flex items-start justify-between gap-4 p-5 border-b border-slate-200">
                <div>
                  <h2 id="inventory-title" className="text-xl font-semibold text-slate-900">Inventaire du coffre</h2>
                  <p className="text-sm text-slate-600">Cochez chaque pièce que vous avez en main.</p>
                </div>
                <button type="button" onClick={() => setOpen(false)} className="p-2 -mr-2 text-slate-500 cursor-pointer" aria-label="Fermer">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ul className="flex-1 min-h-0 overflow-y-auto p-5 space-y-2">
                {enGarde.map(d => (
                  <li key={d.id}>
                    <label className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={presents.has(d.id)}
                        onChange={() => toggle(d.id)}
                        className="w-5 h-5 accent-indigo-600"
                      />
                      <span className="min-w-0">
                        <span className="block font-medium text-slate-900 truncate">{d.docType} · {d.ownerName}</span>
                        <span className="block text-xs text-slate-500 font-mono">{d.code}</span>
                      </span>
                    </label>
                  </li>
                ))}
                {enGarde.length === 0 && <li className="text-sm text-slate-600">Aucune pièce en garde au registre.</li>}
              </ul>
              <div className="p-5 border-t border-slate-200 space-y-3">
                <textarea
                  value={comment}
                  onChange={e => setComment(e.target.value)}
                  rows={2}
                  placeholder="Remarque (facultatif)"
                  aria-label="Remarque"
                  className="w-full p-3 text-sm border border-slate-300 rounded-xl"
                />
                {error && (
                  <p className="text-sm text-rose-700" role="alert">
                    {error}
                  </p>
                )}
                <Button size="lg" className="w-full" disabled={saving} onClick={submit}>
                  {saving
                    ? 'Enregistrement…'
                    : presents.size === enGarde.length
                      ? 'Tout est présent, enregistrer'
                      : `Enregistrer (${enGarde.length - presents.size} manquante(s))`}
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </section>
  );
}
