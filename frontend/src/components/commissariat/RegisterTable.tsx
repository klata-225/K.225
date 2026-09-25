import React, { useState } from 'react';
import { Search, PackageCheck, ChevronRight, Archive } from 'lucide-react';
import { DepositRecord, formatDateTime, isToday, matchesQuery, DEPOSIT_STATUS_LABELS } from './register';
import { inputClass } from '../declaration/formKit';

type Filter = 'garde' | 'restituees' | 'toutes';

interface RegisterTableProps {
  deposits: DepositRecord[];
  query: string;
  onQueryChange: (q: string) => void;
  onOpen: (deposit: DepositRecord) => void;
  onHandOver: (deposit: DepositRecord) => void;
  /** Ligne mise en évidence après un enregistrement */
  highlightId?: string | null;
  /** Limite le nombre de lignes (aperçu sur l'accueil) */
  limit?: number;
  showFilters?: boolean;
}

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'garde', label: 'En garde' },
  { id: 'restituees', label: 'Restituées' },
  { id: 'toutes', label: 'Toutes' },
];

const StatusBadge = ({ status }: { status: DepositRecord['status'] }) => (
  <span
    className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full whitespace-nowrap ${
      status === 'en_garde' ? 'bg-indigo-50 text-indigo-700' : 'bg-emerald-50 text-emerald-800'
    }`}
  >
    <span className={`w-1.5 h-1.5 rounded-full ${status === 'en_garde' ? 'bg-indigo-500' : 'bg-emerald-500'}`} aria-hidden="true" />
    {DEPOSIT_STATUS_LABELS[status]}
  </span>
);

export default function RegisterTable({
  deposits,
  query,
  onQueryChange,
  onOpen,
  onHandOver,
  highlightId,
  limit,
  showFilters = true,
}: RegisterTableProps) {
  const [filter, setFilter] = useState<Filter>('garde');

  const rows = deposits
    .filter(d => (!showFilters ? true : filter === 'toutes' ? true : filter === 'garde' ? d.status === 'en_garde' : d.status === 'restituee'))
    .filter(d => matchesQuery(d, query))
    .sort((a, b) => b.depositedAt.localeCompare(a.depositedAt))
    .slice(0, limit ?? deposits.length);

  return (
    <div>
      {showFilters && (
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <span className="absolute inset-y-0 left-0 pl-4 flex items-center text-slate-400 pointer-events-none">
              <Search className="w-5 h-5" aria-hidden="true" />
            </span>
            <label htmlFor="register-search" className="sr-only">
              Rechercher une pièce
            </label>
            <input
              id="register-search"
              value={query}
              onChange={e => onQueryChange(e.target.value)}
              placeholder="Code, nom, numéro de pièce…"
              className={`${inputClass()} pl-12`}
            />
          </div>
          <div className="flex p-1 bg-slate-100 rounded-xl" role="tablist" aria-label="Filtrer le registre">
            {FILTERS.map(f => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={`min-h-10 px-3 rounded-lg text-sm font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  filter === f.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Table (ordinateur) */}
      <div className={`${showFilters ? 'mt-4' : ''} hidden md:block bg-white border border-slate-200 rounded-2xl overflow-hidden`}>
        <table className="w-full text-left">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr className="text-xs font-semibold text-slate-500">
              <th scope="col" className="px-4 py-3">Code</th>
              <th scope="col" className="px-4 py-3">Pièce</th>
              <th scope="col" className="px-4 py-3">Propriétaire</th>
              <th scope="col" className="px-4 py-3">Déposée</th>
              <th scope="col" className="px-4 py-3">Statut</th>
              <th scope="col" className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map(d => (
              <tr
                key={d.id}
                onClick={() => onOpen(d)}
                className={`cursor-pointer transition-colors ${d.id === highlightId ? 'bg-emerald-50' : 'hover:bg-slate-50'}`}
              >
                <td className="px-4 py-3 font-mono font-semibold text-slate-900 whitespace-nowrap">{d.code}</td>
                <td className="px-4 py-3">
                  <span className="block text-sm font-medium text-slate-900">{d.docType}</span>
                  <span className="block text-xs font-mono text-slate-500">{d.docNumber}</span>
                </td>
                <td className="px-4 py-3 text-sm text-slate-900">{d.ownerName}</td>
                <td className="px-4 py-3 text-sm text-slate-600 whitespace-nowrap">
                  {isToday(d.depositedAt) ? `Aujourd'hui ${formatDateTime(d.depositedAt).split(' ')[1]}` : formatDateTime(d.depositedAt)}
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={d.status} />
                </td>
                <td className="px-4 py-3 text-right">
                  {d.status === 'en_garde' ? (
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        onHandOver(d);
                      }}
                      className="inline-flex items-center gap-1.5 min-h-10 px-3 rounded-xl border border-emerald-200 text-emerald-700 text-sm font-semibold hover:bg-emerald-700 hover:text-white hover:border-emerald-700 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <PackageCheck className="w-4 h-4" aria-hidden="true" />
                      Remettre
                    </button>
                  ) : (
                    <ChevronRight className="w-5 h-5 text-slate-300 inline-block" aria-hidden="true" />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {rows.length === 0 && (
          <div className="p-10 text-center">
            <Archive className="w-8 h-8 text-slate-300 mx-auto" aria-hidden="true" />
            <p className="mt-3 font-semibold text-slate-900">Aucune pièce trouvée</p>
            <p className="mt-1 text-sm text-slate-600">Vérifiez le code ou changez de filtre.</p>
          </div>
        )}
      </div>

      {/* Cartes (mobile) */}
      <ul className={`${showFilters ? 'mt-4' : ''} md:hidden space-y-3`}>
        {rows.map(d => (
          <li key={d.id}>
            <button
              type="button"
              onClick={() => onOpen(d)}
              className={`w-full p-4 bg-white border rounded-2xl text-left cursor-pointer ${d.id === highlightId ? 'border-emerald-300 bg-emerald-50' : 'border-slate-200'}`}
            >
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-lg font-semibold text-slate-900">{d.code}</span>
                <StatusBadge status={d.status} />
              </div>
              <p className="mt-2 font-medium text-slate-900">
                {d.docType} · {d.ownerName}
              </p>
              <p className="text-sm text-slate-600">
                {isToday(d.depositedAt) ? `Aujourd'hui ${formatDateTime(d.depositedAt).split(' ')[1]}` : formatDateTime(d.depositedAt)}
              </p>
            </button>
            {d.status === 'en_garde' && (
              <button
                type="button"
                onClick={() => onHandOver(d)}
                className="mt-2 w-full min-h-12 inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 text-emerald-700 font-semibold cursor-pointer"
              >
                <PackageCheck className="w-4 h-4" aria-hidden="true" />
                Remettre cette pièce
              </button>
            )}
          </li>
        ))}

        {rows.length === 0 && (
          <li className="p-8 text-center bg-white border border-slate-200 rounded-2xl">
            <p className="font-semibold text-slate-900">Aucune pièce trouvée</p>
            <p className="mt-1 text-sm text-slate-600">Vérifiez le code ou changez de filtre.</p>
          </li>
        )}
      </ul>
    </div>
  );
}
