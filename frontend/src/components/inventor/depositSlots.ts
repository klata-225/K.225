/** Délai laissé à l'inventeur pour déposer la pièce, une fois la récompense consignée. */
export const DEPOSIT_DEADLINE_HOURS = 48;

export interface DaySlot {
  /** Date au format jj/mm/aaaa, telle qu'affichée partout dans l'application */
  date: string;
  /** Libellé lisible : « Aujourd'hui », « Demain », puis le jour de la semaine */
  label: string;
  /** Jour et mois, pour compléter le libellé */
  detail: string;
}

const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

const frDate = (d: Date) => d.toLocaleDateString('fr-FR');

/** Les jours possibles pour le dépôt : aujourd'hui et les deux suivants. */
export function depositDays(from: Date = new Date()): DaySlot[] {
  return [0, 1, 2].map(offset => {
    const day = new Date(from);
    day.setDate(day.getDate() + offset);
    const weekday = capitalize(day.toLocaleDateString('fr-FR', { weekday: 'long' }));
    return {
      date: frDate(day),
      label: offset === 0 ? "Aujourd'hui" : offset === 1 ? 'Demain' : weekday,
      detail: day.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }),
    };
  });
}

/** Créneaux d'ouverture du guichet. */
export const DEPOSIT_TIMES = ['08:00', '09:00', '10:00', '11:00', '12:00', '14:00', '15:00', '16:00', '17:00'];

/** Date limite de dépôt, 48 h après la consignation. */
export function depositDeadline(from: Date = new Date()) {
  const limit = new Date(from.getTime() + DEPOSIT_DEADLINE_HOURS * 60 * 60 * 1000);
  return {
    date: frDate(limit),
    day: capitalize(limit.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })),
  };
}

/** Phrase courte du rendez-vous annoncé : « Demain 24 septembre à 10:00 ». */
export function appointmentLabel(day?: string, detail?: string, time?: string) {
  const parts = [day, detail].filter(Boolean).join(' ');
  if (!parts) return time ? `À ${time}` : '';
  return time ? `${parts} à ${time}` : parts;
}
