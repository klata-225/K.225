import React from 'react';
import { ArrowRight, Inbox, PackageCheck, Archive, CheckCircle2, AlertTriangle } from 'lucide-react';
import RegisterTable from './commissariat/RegisterTable';
import { DepositRecord, isToday } from './commissariat/register';
import { UrgentRequest } from './commissariat/alerts';
import AlertsPanel from './commissariat/AlertsPanel';

interface AgentDashboardProps {
  deposits: DepositRecord[];
  alerts: UrgentRequest[];
  setAlerts: React.Dispatch<React.SetStateAction<UrgentRequest[]>>;
  highlightId?: string | null;
  onOpenDeposit: (deposit: DepositRecord) => void;
  onHandOver: (deposit: DepositRecord) => void;
  onGoToRegister: () => void;
  onGoToDepot: () => void;
  /** Panneaux repris sous le contenu sur mobile (barre latérale absente) */
  mobilePanels?: React.ReactNode;
}

export default function AgentDashboard({
  deposits,
  alerts,
  setAlerts,
  highlightId,
  onOpenDeposit,
  onHandOver,
  onGoToRegister,
  onGoToDepot,
  mobilePanels,
}: AgentDashboardProps) {
  const inCustody = deposits.filter(d => d.status === 'en_garde').length;
  const depositedToday = deposits.filter(d => isToday(d.depositedAt)).length;
  const returnedToday = deposits.filter(d => d.retrievedAt && isToday(d.retrievedAt)).length;
  const openAlerts = alerts.filter(a => a.status !== 'Localisé').length;

  const stats = [
    { icon: Archive, value: inCustody, label: 'pièces en garde', tone: 'bg-indigo-50 text-indigo-600' },
    { icon: Inbox, value: depositedToday, label: "déposées aujourd'hui", tone: 'bg-slate-100 text-slate-700' },
    { icon: CheckCircle2, value: returnedToday, label: "remises aujourd'hui", tone: 'bg-emerald-50 text-emerald-700' },
    { icon: AlertTriangle, value: openAlerts, label: 'alertes à traiter', tone: 'bg-rose-50 text-rose-600' },
  ];

  return (
    <div className="space-y-8 text-left">
      {/* Chiffres du poste */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {stats.map(({ icon: Icon, value, label, tone }) => (
          <div key={label} className="p-4 sm:p-5 bg-white border border-slate-200 rounded-2xl">
            <span className={`w-9 h-9 rounded-xl flex items-center justify-center ${tone}`}>
              <Icon className="w-5 h-5" aria-hidden="true" />
            </span>
            <p className="mt-3 font-display text-3xl font-semibold text-slate-900 leading-none">{value}</p>
            <p className="mt-1 text-sm text-slate-600">{label}</p>
          </div>
        ))}
      </section>

      {/* Les deux gestes */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={onGoToDepot}
          className="group flex items-center gap-4 p-5 bg-indigo-600 text-white rounded-3xl text-left cursor-pointer transition-transform active:scale-[0.99]"
        >
          <span className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
            <Inbox className="w-6 h-6" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-semibold">Enregistrer un dépôt</span>
            <span className="block text-sm text-indigo-100/80">Un citoyen apporte une pièce.</span>
          </span>
          <ArrowRight className="w-5 h-5 shrink-0 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onGoToRegister}
          className="group flex items-center gap-4 p-5 bg-white border border-slate-200 rounded-3xl text-left cursor-pointer transition-transform active:scale-[0.99] hover:border-emerald-300"
        >
          <span className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <PackageCheck className="w-6 h-6" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-semibold text-slate-900">Remettre une pièce</span>
            <span className="block text-sm text-slate-600">Choisir dans le registre ou saisir le code.</span>
          </span>
          <ArrowRight className="w-5 h-5 text-slate-400 shrink-0 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
        </button>
      </section>

      {/* Pièces signalées urgentes */}
      <section>
        <AlertsPanel alerts={alerts} setAlerts={setAlerts} tone="light" />
      </section>

      {/* Pièces en garde */}
      <section>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900">Derniers dépôts</h2>
          <button type="button" onClick={onGoToRegister} className="inline-flex items-center gap-1.5 min-h-11 text-sm font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer">
            Voir tout le registre
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-3">
          <RegisterTable
            deposits={deposits.filter(d => d.status === 'en_garde')}
            query=""
            onQueryChange={() => {}}
            onOpen={onOpenDeposit}
            onHandOver={onHandOver}
            highlightId={highlightId}
            limit={6}
            showFilters={false}
          />
        </div>
      </section>

      {/* Historique des remises */}
      <section>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900">Remises récentes</h2>
          <button type="button" onClick={onGoToRegister} className="inline-flex items-center gap-1.5 min-h-11 text-sm font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer">
            Tout l'historique
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-3">
          <RegisterTable
            deposits={deposits.filter(d => d.status === 'restituee')}
            query=""
            onQueryChange={() => {}}
            onOpen={onOpenDeposit}
            onHandOver={onHandOver}
            limit={4}
            showFilters={false}
          />
        </div>
      </section>

      {mobilePanels && <div className="lg:hidden space-y-4">{mobilePanels}</div>}
    </div>
  );
}
