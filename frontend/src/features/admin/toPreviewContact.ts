import type { StoreContact } from '../help/storeContactApi.ts';
import { SETTINGS_TEXTS, type SettingsDraft, type SettingsText } from './storeSettingsApi.ts';

/** What people type between the digits; the server removes the same (WhatsAppNumber.java, TaxId.java). */
const SEPARATORS = /[ +-]/g;

function link(typed: string): string | null {
  return /^https?:\/\/[^\s/]+\.[^\s/]+/i.test(typed) ? typed : null;
}

/** A typed value as the store would show it; null while it is not one the store would take. */
const SHOWN: Partial<Record<SettingsText, (typed: string) => string | null>> = {
  email: (typed) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed) ? typed : null),
  whatsAppNumber: (typed) => {
    const digits = typed.replace(SEPARATORS, '');
    return /^\d{10,15}$/.test(digits) ? digits : null;
  },
  taxId: (typed) => {
    const digits = typed.replace(SEPARATORS, '');
    return /^\d{11}$/.test(digits) ? digits : null;
  },
  instagramUrl: link,
  facebookUrl: link,
  tiktokUrl: link,
  dataFiscalUrl: link,
  consumerDefenseUrl: link,
  federalClaimsUrl: link,
};

/**
 * T-E8-37 (UC-50): the contact and seller data being typed in "Datos de la tienda" as the store's components read
 * them, and the fields left out because what is typed is not complete. The server still has the last word: its rules
 * are stricter (the CUIT's check digit, the official hosts) and it names each field it refuses on saving.
 */
export function toPreviewContact(draft: SettingsDraft): { contact: StoreContact; incomplete: SettingsText[] } {
  const contact: StoreContact = {};
  const incomplete: SettingsText[] = [];
  for (const field of SETTINGS_TEXTS) {
    const typed = draft[field].trim();
    if (typed === '') {
      continue;
    }
    const check = SHOWN[field];
    const shown = check === undefined ? typed : check(typed);
    if (shown === null) {
      incomplete.push(field);
    } else {
      contact[field] = shown;
    }
  }
  return { contact, incomplete };
}
