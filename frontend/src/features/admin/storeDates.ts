import { storeDay } from '../../i18n/formatDate.ts';

/** Date shortcuts of a list, in store dates (yyyy-MM-dd), all ending today (T-E8-44). */
export type DateShortcut = 'WEEK' | 'MONTH' | 'QUARTER';
export const DATE_SHORTCUTS: readonly DateShortcut[] = ['WEEK', 'MONTH', 'QUARTER'];

/** A store date is counted in UTC, where every day has 24 hours. */
function iso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** The first day of the shortcut: this Monday, the 1st, or the same day three months ago (or that month's last). */
export function shortcutStart(shortcut: DateShortcut, now: Date = new Date()): string {
  const today = new Date(`${storeDay(now)}T00:00:00Z`);
  switch (shortcut) {
    case 'WEEK':
      today.setUTCDate(today.getUTCDate() - ((today.getUTCDay() + 6) % 7));
      return iso(today);
    case 'MONTH':
      today.setUTCDate(1);
      return iso(today);
    case 'QUARTER': {
      const day = today.getUTCDate();
      today.setUTCDate(1);
      today.setUTCMonth(today.getUTCMonth() - 3);
      const monthDays = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0)).getUTCDate();
      today.setUTCDate(Math.min(day, monthDays));
      return iso(today);
    }
  }
}
