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

/** Créneaux du samedi et du dimanche matin (postes ouverts le week-end). */
export const WEEKEND_TIMES = ['08:00', '09:00', '10:00', '11:00'];

export interface DepositSlot extends DaySlot {
  /** Heures encore possibles ce jour-là */
  times: string[];
}

/** Date du jour au format AAAA-MM-JJ, en date locale (Africa/Abidjan = UTC, sans heure d'été). */
const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * Jours et heures où la pièce peut encore être déposée : de maintenant jusqu'à
 * la date limite, sans les heures passées, sans les jours fériés, et le
 * week-end seulement si le poste est ouvert. Sans date limite connue, on
 * propose les 3 prochains jours possibles.
 * `holidays` : jours fériés au format AAAA-MM-JJ (liste fournie par KLATA).
 */
export function depositSlots(
  deadlineIso?: string,
  openWeekend = false,
  now: Date = new Date(),
  holidays: readonly string[] = [],
): DepositSlot[] {
  const deadline = deadlineIso ? new Date(deadlineIso) : null;
  const closed = new Set(holidays);
  const slots: DepositSlot[] = [];
  for (let offset = 0; offset < 8; offset += 1) {
    const day = new Date(now);
    day.setDate(day.getDate() + offset);
    day.setHours(0, 0, 0, 0);
    if (deadline && day > deadline) break;
    if (!deadline && slots.length >= 3) break;

    const weekend = day.getDay() === 0 || day.getDay() === 6;
    if (weekend && !openWeekend) continue;
    if (closed.has(isoDay(day))) continue;

    const times = (weekend ? WEEKEND_TIMES : DEPOSIT_TIMES).filter(time => {
      const [h, m] = time.split(':').map(Number);
      const moment = new Date(day);
      moment.setHours(h, m, 0, 0);
      return moment > now && (!deadline || moment <= deadline);
    });
    if (times.length === 0) continue;

    const weekday = capitalize(day.toLocaleDateString('fr-FR', { weekday: 'long' }));
    slots.push({
      date: frDate(day),
      label: offset === 0 ? "Aujourd'hui" : offset === 1 ? 'Demain' : weekday,
      detail: day.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }),
      times,
    });
  }
  return slots;
}
