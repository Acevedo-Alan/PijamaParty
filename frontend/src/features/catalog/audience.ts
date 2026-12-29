import type { components } from '../../api/schema.d.ts';

/** What the server stores: the names from before the shop had two audiences (T-E7-156). */
export type StoredAudience = NonNullable<components['schemas']['FilterOptionsResponse']['audiences']>[number];

/** Who a product is for, as everybody sees it: adults or children. */
export type Audience = 'ADULTS' | 'KIDS';

export const AUDIENCES: readonly Audience[] = ['ADULTS', 'KIDS'];

/** The stored values each audience gathers. A filter sends all of them; the early request writes them in this order. */
const STORED: Record<Audience, readonly StoredAudience[]> = { ADULTS: ['WOMEN', 'MEN', 'UNISEX'], KIDS: ['KIDS'] };

export function storedAudiences(audiences: readonly Audience[]): StoredAudience[] {
  return audiences.flatMap((audience) => STORED[audience]);
}

export function toAudience(stored: StoredAudience): Audience {
  return stored === 'KIDS' ? 'KIDS' : 'ADULTS';
}

/** How a product for this audience is saved: an adult's is for women and men alike. */
export function savedAudience(audience: Audience): StoredAudience {
  return audience === 'KIDS' ? 'KIDS' : 'UNISEX';
}

/** The page of each audience, whose link and canonical address these are. */
export const AUDIENCE_PATHS: Record<Audience, string> = { ADULTS: '/adultos', KIDS: '/ninos' };
