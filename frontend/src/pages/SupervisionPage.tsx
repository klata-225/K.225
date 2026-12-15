import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ArrowLeft, RefreshCw } from 'lucide-react';
import { supervision } from '../api/klata';
import { ApiSupervision } from '../api/types';

interface SupervisionPageProps {
  onBack: () => void;
}

const fcfa = (n: number) => `${n.toLocaleString('fr-FR')} FCFA`;
const date = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';

function Stat({ label, value, tone = 'default' }: { label: string; value: React.ReactNode; tone?: 'default' | 'alert' }) {
  return (
    <div className={`p-4 rounded-2xl border ${tone === 'alert' ? 'bg-rose-50 border-rose-200' : 'bg-white border-slate-200'}`}>
      <p className="text-xs text-slate-600">{label}</p>
      <p className={`mt-1 text-2xl font-semibold ${tone === 'alert' ? 'text-rose-800' : 'text-slate-900'}`}>{value}</p>
    </div>
  );
}

/** Tableau de bord de l'équipe KLATA : activité, postes, points à traiter. */
export default function SupervisionPage({ onBack }: SupervisionPageProps) {
  const [data, setData] = useState<ApiSupervision | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const charger = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await supervision.tableau());
    } catch (erreur) {
      setError(erreur instanceof Error ? erreur.message : 'Chargement impossible.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void charger();
  }, [charger]);

  const i = data?.indicateurs;
  const t = data?.a_traiter;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8" id="supervision">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 min-h-11 -ml-1 pr-3 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Retour
          </button>
          <h1 className="font-display text-3xl font-semibold text-slate-900">Supervision</h1>
          {data && <p className="text-sm text-slate-500">Mis à jour le {date(data.genere_le)}</p>}
        </div>
        <button
          type="button"
          onClick={() => void charger()}
          disabled={loading}
          className="inline-flex items-center gap-2 min-h-11 px-4 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Actualiser
        </button>
      </header>

      {error && (
        <p className="p-4 bg-rose-50 text-rose-800 rounded-2xl" role="alert">
          {error}
        </p>
      )}

      {i && t && (
        <>
          <section aria-labelledby="sup-activite" className="space-y-3">
            <h2 id="sup-activite" className="text-lg font-semibold text-slate-900">Activité</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Stat label="Pertes déclarées" value={i.pertes_declarees} />
              <Stat label="Pièces trouvées" value={i.pieces_trouvees} />
              <Stat label="Dossiers payés" value={i.dossiers_payes} />
              <Stat label="Restitutions" value={i.restitutions} />
              <Stat label="Taux de restitution" value={i.taux_restitution === null ? '—' : `${i.taux_restitution} %`} />
              <Stat
                label="Délai moyen paiement → remise"
                value={i.delai_moyen_restitution_heures === null ? '—' : `${i.delai_moyen_restitution_heures} h`}
              />
              <Stat label="En séquestre" value={fcfa(i.sommes_en_sequestre)} />
              <Stat label="Commissions encaissées" value={fcfa(i.commissions_encaissees)} />
              <Stat label="Part police à reverser" value={fcfa(i.parts_police_dues)} />
              <Stat label="Part police reversée" value={fcfa(i.parts_police_versees)} />
            </div>
          </section>

          <section aria-labelledby="sup-traiter" className="space-y-3">
            <h2 id="sup-traiter" className="text-lg font-semibold text-slate-900">À traiter</h2>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              <Stat label={`Retraits en attente (${fcfa(t.retraits_montant)})`} value={t.retraits_en_attente} tone={t.retraits_en_attente ? 'alert' : 'default'} />
              <Stat label="Identités à vérifier" value={t.identites_a_verifier} tone={t.identites_a_verifier ? 'alert' : 'default'} />
              <Stat label="Écarts de paiement" value={t.ecarts_paiement} tone={t.ecarts_paiement ? 'alert' : 'default'} />
              <Stat label="Dépôts en litige" value={t.depots_en_litige} tone={t.depots_en_litige ? 'alert' : 'default'} />
              <Stat label="Reversements police à verser" value={t.reversements_police_a_verser} tone={t.reversements_police_a_verser ? 'alert' : 'default'} />
              <Stat label="SMS abandonnés" value={t.sms_abandonnes} tone={t.sms_abandonnes ? 'alert' : 'default'} />
              <Stat label="Dossiers à déposer sous 12 h" value={data!.dossiers_en_retard.length} tone={data!.dossiers_en_retard.some(d => d.depassee) ? 'alert' : 'default'} />
            </div>

            {t.comptes_a_risque.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-2xl">
                <p className="px-4 pt-4 text-sm font-semibold text-slate-900">Comptes à surveiller</p>
                <ul className="divide-y divide-slate-100">
                  {t.comptes_a_risque.map(c => (
                    <li key={c.compte} className="flex items-start gap-3 p-4">
                      <AlertTriangle className="w-5 h-5 mt-0.5 text-amber-600 shrink-0" aria-hidden="true" />
                      <span className="flex-1 min-w-0">
                        <span className="block font-mono text-sm text-slate-900">{c.telephone}</span>
                        <span className="block text-sm text-slate-600">{c.raisons.join(' · ')}</span>
                      </span>
                      <span className="font-semibold text-amber-800">{c.score}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section aria-labelledby="sup-postes" className="space-y-3">
            <h2 id="sup-postes" className="text-lg font-semibold text-slate-900">Postes</h2>
            <div className="overflow-x-auto bg-white border border-slate-200 rounded-2xl">
              <table className="w-full text-sm">
                <thead className="text-left text-slate-500">
                  <tr>
                    <th scope="col" className="p-3 font-medium">Poste</th>
                    <th scope="col" className="p-3 font-medium">En garde</th>
                    <th scope="col" className="p-3 font-medium">+ de 7 jours</th>
                    <th scope="col" className="p-3 font-medium">Dépôts 30 j</th>
                    <th scope="col" className="p-3 font-medium">Remises 30 j</th>
                    <th scope="col" className="p-3 font-medium">Agents</th>
                    <th scope="col" className="p-3 font-medium">Part police due</th>
                    <th scope="col" className="p-3 font-medium">Dernier inventaire</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data!.postes.map(p => (
                    <tr key={p.id}>
                      <th scope="row" className="p-3 text-left font-medium text-slate-900">
                        {p.libelle}
                        <span className="block text-xs font-normal text-slate-500">Activité : {date(p.derniere_activite)}</span>
                      </th>
                      <td className="p-3">{p.en_garde}</td>
                      <td className={`p-3 ${p.en_garde_plus_7_jours ? 'text-rose-700 font-semibold' : ''}`}>{p.en_garde_plus_7_jours}</td>
                      <td className="p-3">{p.depots_30_jours}</td>
                      <td className="p-3">{p.restitutions_30_jours}</td>
                      <td className={`p-3 ${p.agents_actifs ? '' : 'text-rose-700 font-semibold'}`}>{p.agents_actifs}</td>
                      <td className="p-3 font-chiffre tabular-nums">{fcfa(p.part_police_due)}</td>
                      <td className="p-3">{date(p.dernier_inventaire)}</td>
                    </tr>
                  ))}
                  {data!.postes.length === 0 && (
                    <tr>
                      <td colSpan={8} className="p-6 text-center text-slate-500">Aucun poste actif pour le moment.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {data!.dossiers_en_retard.length > 0 && (
            <section aria-labelledby="sup-retards" className="space-y-3">
              <h2 id="sup-retards" className="text-lg font-semibold text-slate-900">Dépôts attendus</h2>
              <ul className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
                {data!.dossiers_en_retard.map(d => (
                  <li key={d.dossier} className="flex items-center justify-between gap-3 p-4 text-sm">
                    <span className="font-mono">{d.code_depot}</span>
                    <span className={d.depassee ? 'text-rose-700 font-semibold' : 'text-slate-600'}>
                      {d.depassee ? 'Délai dépassé' : 'Avant'} le {date(d.date_limite_depot)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
