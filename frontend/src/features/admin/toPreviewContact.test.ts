import { describe, expect, it } from 'vitest';
import { toPreviewContact } from './toPreviewContact.ts';
import { SETTINGS_TEXTS, type SettingsDraft } from './storeSettingsApi.ts';

const empty = {
  ...Object.fromEntries(SETTINGS_TEXTS.map((field) => [field, ''])),
  lowStockThreshold: '3',
  version: 1,
} as SettingsDraft;

describe('the store data being typed as the store shows it (UC-50)', () => {
  it('given typed values, when previewed, then they are cleaned as the server does and empty ones are left out', () => {
    const { contact, incomplete } = toPreviewContact({
      ...empty,
      whatsAppNumber: ' +54 9 342 400-0000 ',
      taxId: '30-00000000-7',
      legalName: ' Ejemplo SRL ',
    });

    expect(contact).toEqual({ whatsAppNumber: '5493424000000', taxId: '30000000007', legalName: 'Ejemplo SRL' });
    expect(incomplete).toEqual([]);
  });

  it('given values still incomplete, when previewed, then they are left out and named', () => {
    const { contact, incomplete } = toPreviewContact({
      ...empty,
      email: 'hola@',
      taxId: '30-000000',
      whatsAppNumber: '342',
      instagramUrl: 'javascript:alert(1)',
    });

    expect(contact).toEqual({});
    expect(incomplete).toEqual(['email', 'whatsAppNumber', 'instagramUrl', 'taxId']);
  });
});
