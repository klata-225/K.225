import React, { useEffect } from 'react';
import { Bell, Coins, Check, HandHeart, Landmark, Search, CalendarClock, ShieldCheck } from 'lucide-react';
import { ApiNotification } from '../../api/types';

interface NotificationsListProps {
  notifications: ApiNotification[];
  /** Appelé à l'ouverture : les notifications affichées sont marquées lues */
  onReadAll: () => void;
}

/** Icône selon le type d'événement */
const ICONS: Record<string, React.ElementType> = {
  MATCH: Search,
  ACCES: HandHeart,
  CONFIRMATION: ShieldCheck,
  PAIEMENT: Coins,
  SEQUESTRE: Coins,
  LIBERATION: Check,
  RDV: CalendarClock,
};

/** « il y a 5 min », « hier à 14:20 », « 12/09/2026 » */
const when = (iso: string) => {
  const date = new Date(iso);
  const minutes = Math.round((Date.now() - date.getTime()) / 60000);
  if (minutes < 1) return "À l'instant";
  if (minutes < 60) return `Il y a ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `Il y a ${hours} h`;
  const time = date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  if (hours < 48) return `Hier à ${time}`;
  return date.toLocaleDateString('fr-FR');
};

export default function NotificationsList({ notifications, onReadAll }: NotificationsListProps) {
  const unread = notifications.some(n => !n.is_read);

  // Laisse le temps de voir ce qui est nouveau avant de tout marquer comme lu
  useEffect(() => {
    if (!unread) return;
    const timer = setTimeout(onReadAll, 1500);
    return () => clearTimeout(timer);
  }, [unread, onReadAll]);

  if (notifications.length === 0) {
    return (
      <div className="p-8 text-center bg-white border border-slate-200 rounded-3xl space-y-3">
        <span className="mx-auto w-12 h-12 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center">
          <Bell className="w-6 h-6" aria-hidden="true" />
        </span>
        <p className="text-slate-600">Aucune notification pour le moment.</p>
      </div>
    );
  }

  return (
    <ul className="bg-white border border-slate-200 rounded-3xl divide-y divide-slate-100" id="notifications-list">
      {notifications.map(n => {
        const Icon = ICONS[n.type_notif] ?? Landmark;
        return (
          <li key={n.id} className={`flex items-start gap-3 p-4 ${n.is_read ? '' : 'bg-indigo-50/60'}`}>
            <span
              className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                n.is_read ? 'bg-slate-100 text-slate-500' : 'bg-indigo-100 text-indigo-700'
              }`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-3">
                <p className={`text-slate-900 ${n.is_read ? 'font-medium' : 'font-semibold'}`}>{n.titre}</p>
                <span className="text-xs text-slate-500 shrink-0">{when(n.created_at)}</span>
              </div>
              <p className="mt-0.5 text-sm text-slate-600 leading-relaxed">{n.message}</p>
            </div>
            {!n.is_read && <span className="sr-only">Non lue</span>}
          </li>
        );
      })}
    </ul>
  );
}
