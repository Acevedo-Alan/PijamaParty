import { useQuery } from '@tanstack/react-query';
import { fetchMercadoPagoReady } from './openingApi.ts';
import { fetchStoreSettings, type SettingsText } from './storeSettingsApi.ts';
import { useShipping } from './useShipping.ts';

/** T-E8-43: what the store cannot open without, in the order the card shows it. */
export type OpeningItem = 'STORE_DATA' | 'SHIPPING' | 'MERCADO_PAGO' | 'PRODUCTS';

export interface OpeningEntry {
  item: OpeningItem;
  /** UNKNOWN: its data could not be read. */
  state: 'DONE' | 'PENDING' | 'UNKNOWN';
  /** Of STORE_DATA, what is still empty. */
  missing: RequiredText[];
  /** Of SHIPPING, the provinces with a cost; of PRODUCTS, the published ones. */
  count: number;
}

/** Every read only this card makes; "Actualizar" reads them again. */
export const OPENING_KEY = ['admin', 'opening'] as const;

/** What "Datos de la tienda" needs to be complete: the contact and the legal data of the footer (UC-36). */
export const REQUIRED_TEXTS = ['whatsAppNumber', 'email', 'legalName', 'taxId', 'vatCondition', 'legalAddress'] as const satisfies readonly SettingsText[];
export type RequiredText = (typeof REQUIRED_TEXTS)[number];

/** The summary's own read, which this card shares: undefined while it loads, null when it failed. */
type PublishedProducts = number | null | undefined;

/**
 * The opening checklist, worked out from reads the back office already has: the settings, the shipping costs, the
 * payment methods of the checkout (only whether MercadoPago's card form can open: its key is not shown) and the
 * summary's count of published products. Null until every read ended, so the card does not change under the eyes.
 */
export function useOpeningChecklist(publishedProducts: PublishedProducts): OpeningEntry[] | null {
  // Its own key: the settings page edits a draft made from its own read.
  const settings = useQuery({
    queryKey: [...OPENING_KEY, 'settings'],
    queryFn: ({ signal }) => fetchStoreSettings(signal),
    staleTime: 0,
    retry: false,
  });
  const shipping = useShipping();
  const mercadoPago = useQuery({
    queryKey: [...OPENING_KEY, 'mercado-pago'],
    queryFn: ({ signal }) => fetchMercadoPagoReady(signal),
    staleTime: 0,
    retry: false,
  });
  if (settings.isPending || shipping.isPending || mercadoPago.isPending || publishedProducts === undefined) {
    return null;
  }
  const entry = (item: OpeningItem, done: boolean | undefined, rest: Partial<OpeningEntry> = {}): OpeningEntry => ({
    item,
    state: done === undefined ? 'UNKNOWN' : done ? 'DONE' : 'PENDING',
    missing: [],
    count: 0,
    ...rest,
  });
  const missing = settings.data === undefined ? [] : REQUIRED_TEXTS.filter((text) => settings.data[text].trim() === '');
  const provinces = shipping.data?.zones.filter((zone) => zone.costCents !== null).length;
  return [
    entry('STORE_DATA', settings.data && missing.length === 0, { missing }),
    entry('SHIPPING', provinces === undefined ? undefined : provinces > 0, { count: provinces ?? 0 }),
    entry('MERCADO_PAGO', mercadoPago.data),
    entry('PRODUCTS', publishedProducts === null ? undefined : publishedProducts > 0, { count: publishedProducts ?? 0 }),
  ];
}
