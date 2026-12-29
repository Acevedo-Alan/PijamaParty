import { api } from '../../api/client.ts';
import { isTimeout } from '../../api/timeLimit.ts';
import type { components, paths } from '../../api/schema.d.ts';
import { displayProductName, isSingleValue, isUnspecifiedMaterial } from './displayText.ts';
import type { PlaceholderDataUrl } from '../../components/BlurredImage.tsx';
import type { PriceCount } from './priceScale.ts';
import { AUDIENCES, storedAudiences, toAudience, type Audience, type StoredAudience } from './audience.ts';
import { defaultSort, type ListingCriteria, type ProductFilters, type Season } from './listingCriteria.ts';

type ListItemResponse = components['schemas']['ProductListItemResponse'];
/** The placeholder and files of a photo, as the listing and the detail send them. */
type ImageResponse = Pick<components['schemas']['ListingImageResponse'], 'placeholder' | 'files'>;
type ListingQuery = NonNullable<paths['/api/catalog/products']['get']['parameters']['query']>;
type ListingResponse = NonNullable<
  paths['/api/catalog/products']['get']['responses'][200]['content']
>['application/json'];
type FilterQuery = NonNullable<paths['/api/catalog/filters/counts']['get']['parameters']['query']>;

export interface ListingImage {
  /** The smallest file, for browsers that ignore srcset. */
  src: string;
  /** The 400, 800 and 1200 px files of the photo (UC-01). */
  srcSet: string;
  placeholder?: PlaceholderDataUrl;
}

/** A category as its card shows it (UC-30, T-E7-153). */
export interface CategoryCardData {
  slug: string;
  name: string;
  /** Its published products, as many as its listing shows. */
  count: number;
  /** The first photo of its newest product with stock, or of its newest one when all are sold out; null without photos. */
  photo: ListingImage | null;
}

export interface ListedProduct {
  slug: string;
  name: string;
  /** The first photo of the product; null when it has none. */
  image: ListingImage | null;
  /** The photo after the first, shown over it on hover (T-E7-14); null without one. */
  secondImage: ListingImage | null;
  fromPriceCents: number;
  /** Its variants have more than one price: the card says "Desde" only then (UC-01). */
  priceVaries: boolean;
  soldOut: boolean;
  /** The available units of all its variants together, for "Últimas unidades" (T-E1-36). */
  availableUnits: number;
  /** The colors with stock, in display order (D-04). */
  colors: string[];
  /** Every size, in display order, each saying whether one of its colors has stock (T-E7-35). */
  sizes: SizeOffer[];
  /** Created in the last 30 days (D-05). */
  isNew: boolean;
}

export interface SizeOffer {
  size: string;
  inStock: boolean;
}

/**
 * One page of GET /api/catalog/products, with how many products match in all (D-11). An unknown or inactive
 * category is an expected answer, not an error.
 */
export type ListingPage =
  | { status: 'listed'; items: ListedProduct[]; hasMore: boolean; total: number }
  | { status: 'unknownCategory' };

interface ImageFile {
  width: number;
  url: string;
}

function isPlaceholder(value: string | undefined): value is PlaceholderDataUrl {
  return value?.startsWith('data:image/') === true;
}

/** The photo with its srcset, smallest file first; null when it has no complete file. */
export function toImage(image: ImageResponse | null | undefined): ListingImage | null {
  const files = (image?.files ?? [])
    .filter((file): file is ImageFile => file.width !== undefined && file.url !== undefined)
    .toSorted((a, b) => a.width - b.width);
  const smallest = files[0];
  if (smallest === undefined) {
    return null;
  }
  const srcSet = files.map((file) => `${file.url} ${String(file.width)}w`).join(', ');
  const placeholder = image?.placeholder;
  return isPlaceholder(placeholder) ? { src: smallest.url, srcSet, placeholder } : { src: smallest.url, srcSet };
}

function toProduct(item: ListItemResponse): ListedProduct {
  const { slug, name, fromPriceCents } = item;
  if (slug === undefined || name === undefined || fromPriceCents === undefined) {
    throw new Error('Incomplete product in the catalog listing');
  }
  return {
    slug,
    name: displayProductName(name),
    image: toImage(item.image),
    secondImage: toImage(item.secondImage),
    fromPriceCents,
    priceVaries: item.priceVaries === true,
    soldOut: item.soldOut === true,
    availableUnits: item.availableUnits ?? 0,
    colors: item.colors ?? [],
    sizes: (item.sizes ?? []).flatMap(({ size, inStock }) => (size === undefined ? [] : [{ size, inStock: inStock === true }])),
    isNew: item.isNew === true,
  };
}

/** The filters of a listing or search as the API takes them: the empty ones are left out. */
function filterQuery(category: string | undefined, text: string | undefined, filters: ProductFilters): FilterQuery {
  return {
    ...(text === undefined ? {} : { q: text }),
    ...(category === undefined ? {} : { category }),
    ...(filters.sizes.length === 0 ? {} : { size: filters.sizes }),
    ...(filters.colors.length === 0 ? {} : { color: filters.colors }),
    ...(filters.materials.length === 0 ? {} : { material: filters.materials }),
    ...(filters.seasons.length === 0 ? {} : { season: filters.seasons }),
    ...(filters.audiences.length === 0 ? {} : { audience: storedAudiences(filters.audiences) }),
    ...(filters.minPriceCents === undefined ? {} : { minPrice: filters.minPriceCents }),
    ...(filters.maxPriceCents === undefined ? {} : { maxPrice: filters.maxPriceCents }),
    ...(filters.inStock === true ? { inStock: true } : {}),
  };
}

/** The API query of a listing or search page; the default sort is left out. */
export function toQuery(category: string | undefined, criteria: ListingCriteria, page: number): ListingQuery {
  const { filters, sort, text } = criteria;
  return {
    ...filterQuery(category, text, filters),
    ...(sort === defaultSort(criteria) || sort === 'RELEVANCE' ? {} : { sort }),
    page,
  };
}

/** A query as `URLSearchParams` writes it, to compare it with the early one. */
export function queryText(query: ListingQuery): string {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) {
    for (const one of Array.isArray(value) ? value : [value]) {
      params.append(name, String(one));
    }
  }
  return params.toString();
}

/**
 * The answer index.html asked for before the app loaded (earlyProduct.ts, T-E6-32), once and only for that query; undefined
 * when it is another one or it failed, so the caller asks again. One that ran out of time fails, as takeEarlyAnswer.
 */
async function takeEarlyPage(query: ListingQuery): Promise<{ data: ListingResponse | undefined; status: number } | undefined> {
  const early = window.earlyListing;
  window.earlyListing = undefined;
  if (early?.query !== queryText(query)) {
    return undefined;
  }
  try {
    const response = await early.response;
    if (response.status === 404) {
      return { data: undefined, status: 404 };
    }
    return response.ok ? { data: (await response.json()) as ListingResponse, status: response.status } : undefined;
  } catch (error) {
    if (isTimeout(error)) {
      throw error;
    }
    return undefined;
  }
}

async function askForPage(query: ListingQuery, signal: AbortSignal | undefined) {
  const { data, response } = await api.GET('/api/catalog/products', { params: { query }, signal: signal ?? null });
  return { data, status: response.status };
}

/** The listed products of the whole shop, or of one category by slug, filtered and sorted, 24 per page from 0. */
export async function fetchProductPage(
  category: string | undefined,
  criteria: ListingCriteria,
  page: number,
  signal?: AbortSignal,
): Promise<ListingPage> {
  const query = toQuery(category, criteria, page);
  const early = await takeEarlyPage(query);
  const { data, status } = early ?? (await askForPage(query, signal));
  if (status === 404) {
    return { status: 'unknownCategory' };
  }
  if (data === undefined) {
    throw new Error(`Catalog listing failed with status ${String(status)}`);
  }
  const items = (data.items ?? []).map(toProduct);
  return { status: 'listed', items, hasMore: data.hasMore === true, total: data.total ?? items.length };
}

/** What the filters panel offers (UC-02): the values of the listed products, not narrowed by the other filters. */
export interface FilterOptions {
  sizes: string[];
  colors: string[];
  materials: string[];
  seasons: Season[];
  audiences: Audience[];
  /** The lowest and highest "from" price in cents; null without listed products. */
  priceRange: { minCents: number; maxCents: number } | null;
}

export type FilterOptionsAnswer = { status: 'found'; options: FilterOptions } | { status: 'unknownCategory' };

/** The filter options of the whole shop, or of one category by slug. */
export async function fetchFilterOptions(
  category: string | undefined,
  signal?: AbortSignal,
): Promise<FilterOptionsAnswer> {
  const query = category === undefined ? {} : { category };
  const { data, response } = await api.GET('/api/catalog/filters', { params: { query }, signal: signal ?? null });
  if (response.status === 404) {
    return { status: 'unknownCategory' };
  }
  if (data === undefined) {
    throw new Error(`Filter options failed with status ${String(response.status)}`);
  }
  const { minPriceCents, maxPriceCents } = data;
  return {
    status: 'found',
    options: {
      sizes: data.sizes ?? [],
      // "Único" is what a product without colors stores: nobody filters by it (T-E1-34).
      colors: (data.colors ?? []).filter((color) => !isSingleValue(color)),
      materials: (data.materials ?? []).filter((material) => !isUnspecifiedMaterial(material)),
      seasons: data.seasons ?? [],
      audiences: AUDIENCES.filter((audience) => (data.audiences ?? []).some((stored) => toAudience(stored) === audience)),
      priceRange:
        typeof minPriceCents === 'number' && typeof maxPriceCents === 'number'
          ? { minCents: minPriceCents, maxCents: maxPriceCents }
          : null,
    },
  };
}

/** How many products each option of the panel would show (T-E7-128); an option without products has no entry. */
export interface FilterCounts {
  total: number;
  /** The same choices with "Solo con stock" on. */
  inStock: number;
  sizes: ReadonlyMap<string, number>;
  colors: ReadonlyMap<string, number>;
  materials: ReadonlyMap<string, number>;
  seasons: ReadonlyMap<string, number>;
  audiences: ReadonlyMap<string, number>;
  /** The "from" prices of the products that pass every filter but the price range. */
  prices: PriceCount[];
}

function toCounts(options: components['schemas']['OptionCountResponse'][] | undefined): ReadonlyMap<string, number> {
  return new Map((options ?? []).map(({ value, products }) => [value ?? '', products ?? 0]));
}

/**
 * T-E7-156: the server counts a unisex product under women and under men, so the adults are both counts less the
 * unisex ones.
 */
function audienceCounts(options: components['schemas']['OptionCountResponse'][] | undefined): ReadonlyMap<string, number> {
  const stored = toCounts(options);
  const of = (audience: StoredAudience) => stored.get(audience) ?? 0;
  const counts: [Audience, number][] = [['ADULTS', of('WOMEN') + of('MEN') - of('UNISEX')], ['KIDS', of('KIDS')]];
  return new Map(counts.filter(([, products]) => products > 0));
}

/** The counts of the whole shop, one category or a search, for some filters. */
export async function fetchFilterCounts(
  category: string | undefined,
  text: string | undefined,
  filters: ProductFilters,
  signal?: AbortSignal,
): Promise<FilterCounts> {
  const query = filterQuery(category, text, filters);
  const { data, response } = await api.GET('/api/catalog/filters/counts', { params: { query }, signal: signal ?? null });
  if (data === undefined) {
    throw new Error(`Filter counts failed with status ${String(response.status)}`);
  }
  return {
    total: data.total ?? 0,
    inStock: data.inStock ?? 0,
    sizes: toCounts(data.sizes),
    colors: toCounts(data.colors),
    materials: toCounts(data.materials),
    seasons: toCounts(data.seasons),
    audiences: audienceCounts(data.audiences),
    prices: (data.prices ?? []).map(({ priceCents, products }) => ({ cents: priceCents ?? 0, products: products ?? 0 })),
  };
}

/** Every category with published products, by position, in one request (T-E7-155). */
export async function fetchCategoryCards(signal?: AbortSignal): Promise<CategoryCardData[]> {
  const { data, response } = await api.GET('/api/catalog/categories/cards', { signal: signal ?? null });
  if (data === undefined) {
    throw new Error(`Category cards failed with status ${String(response.status)}`);
  }
  return (data.items ?? []).flatMap(({ slug, name, products, photo }) =>
    slug === undefined || name === undefined
      ? []
      : [{ slug, name, count: products ?? 0, photo: toImage(photo) }],
  );
}
