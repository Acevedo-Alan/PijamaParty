import { esAdmin } from '../../i18n/esAdmin.ts';
import { formatDate, formatTime, storeDay } from '../../i18n/formatDate.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

/** "Hoy, 14:30" and "Ayer, 09:15" in store time (T-E8-46), then the date alone: older hours say nothing in a list. */
export function whenPlaced(date: Date, now: Date = new Date()): string {
  const day = storeDay(date);
  if (day === storeDay(now)) {
    return esAdmin.today(formatTime(date));
  }
  // Argentina has no clock changes: a day ago is always yesterday's date.
  return day === storeDay(new Date(now.getTime() - DAY_MS)) ? esAdmin.yesterday(formatTime(date)) : formatDate(date);
}
