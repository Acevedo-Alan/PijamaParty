import { es } from '../../i18n/es.ts';
import { AUDIENCE_PATHS, AUDIENCES } from './audience.ts';
import { NO_FILTERS, toSearchParams, type ProductFilters } from './listingCriteria.ts';

/** A link of the store navigation (UC-31): the home listing with one filter, or none for "Todo". */
export interface StoreLinkTarget {
  label: string;
  filters: ProductFilters;
  /** The page it opens instead of the home listing (T-E7-156). */
  page?: string;
}

/** UC-31: Todo, then the audiences, each with its own page (T-E7-156), then the season (`temporada`): summer since T-E7-91. */
export const STORE_LINKS: readonly StoreLinkTarget[] = [
  { label: es.header.all, filters: NO_FILTERS },
  ...AUDIENCES.map((audience) => ({
    label: es.audiences[audience],
    filters: { ...NO_FILTERS, audiences: [audience] },
    page: AUDIENCE_PATHS[audience],
  })),
  { label: es.header.season, filters: { ...NO_FILTERS, seasons: ['SUMMER'] } },
];

/** The URL query of some filters, without a sort: the links always open the default one. */
export function filtersQuery(filters: ProductFilters): string {
  return toSearchParams({ filters, sort: 'NEWEST' }).toString();
}

/**
 * T-E7-76: the header link whose filter is exactly the one applied ("Adultos"), so the listing can name it; nothing
 * without filters ("Todo" is the whole shop) or with any other combination.
 */
export function storeLinkLabel(filters: ProductFilters): string | undefined {
  const query = filtersQuery(filters);
  return query === '' ? undefined : STORE_LINKS.find((link) => filtersQuery(link.filters) === query)?.label;
}
