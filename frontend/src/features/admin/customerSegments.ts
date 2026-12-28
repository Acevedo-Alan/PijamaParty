import { storeDay } from '../../i18n/formatDate.ts';
import type { CustomerSummary } from './customersApi.ts';
import { shortcutStart } from './storeDates.ts';

/** T-E8-44: the chips over "Clientes", worked out from the rows the list already reads. */
export type CustomerSegment = 'WITH_ORDERS' | 'WITHOUT_ORDERS' | 'FREQUENT' | 'NEW';
export const CUSTOMER_SEGMENTS: readonly CustomerSegment[] = ['WITH_ORDERS', 'WITHOUT_ORDERS', 'FREQUENT', 'NEW'];
/** Orders from which a customer is frequent. */
const FREQUENT_ORDERS = 3;

export function inSegment(customer: CustomerSummary, segment: CustomerSegment, now: Date = new Date()): boolean {
  switch (segment) {
    case 'WITH_ORDERS':
      return customer.orders > 0;
    case 'WITHOUT_ORDERS':
      return customer.orders === 0;
    case 'FREQUENT':
      return customer.orders >= FREQUENT_ORDERS;
    case 'NEW':
      return storeDay(customer.registeredAt) >= shortcutStart('MONTH', now);
  }
}

/** "Ana María Gómez" to "AG": the first letters of the first and last words. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/);
  const letters = words.length > 1 ? [words[0], words.at(-1)] : words;
  return letters.map((word) => Array.from(word ?? '')[0] ?? '').join('').toLocaleUpperCase('es-AR');
}
