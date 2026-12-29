import { vi, type MockInstance } from 'vitest';
import { api } from '../api/client.ts';
import type { components } from '../api/schema.d.ts';
import type { Audience } from '../features/catalog/audience.ts';

export type ListItem = components['schemas']['ProductListItemResponse'];
export type FilterOptionsBody = components['schemas']['FilterOptionsResponse'];

/** What openapi-fetch resolves to: data on success, the problem otherwise, and always the response. */
export function answer(status: number, body?: unknown) {
  return {
    data: status < 300 ? body : undefined,
    error: status < 300 ? undefined : body,
    response: new Response(null, { status }),
  } as never;
}

export function product(slug: string, overrides: Partial<ListItem> = {}): ListItem {
  return {
    slug,
    name: `Pijama ${slug}`,
    image: {
      placeholder: 'data:image/webp;base64,AAAA',
      files: [
        { width: 400, url: `/media/${slug}-400.webp` },
        { width: 800, url: `/media/${slug}-800.webp` },
        { width: 1200, url: `/media/${slug}-1200.webp` },
      ],
    },
    fromPriceCents: 1_234_500,
    soldOut: false,
    availableUnits: 12,
    colors: [],
    isNew: false,
    ...overrides,
  };
}

export function products(count: number, prefix: string): ListItem[] {
  return Array.from({ length: count }, (_, index) => product(`${prefix}-${String(index)}`));
}

/** A page of the listing; without a total, the page holds every match. */
export function listed(items: ListItem[], hasMore = false, total = items.length) {
  return answer(200, { items, hasMore, total });
}

export function filterOptions(overrides: Partial<FilterOptionsBody> = {}) {
  return answer(200, {
    sizes: ['S', 'M', 'L'],
    colors: ['Rosa', 'Celeste'],
    materials: ['Algodón', 'Satén'],
    seasons: ['SUMMER', 'WINTER'],
    audiences: ['WOMEN', 'MEN', 'KIDS'],
    minPriceCents: 1_200_000,
    maxPriceCents: 3_450_050,
    ...overrides,
  });
}

/** The counts of the filters panel (T-E7-128): 9 products, none in size L nor for kids; 5 for women alone, 1 for men and 3 unisex. */
export function filterCounts(overrides: Partial<components['schemas']['FilterCountsResponse']> = {}) {
  return answer(200, {
    total: 9,
    inStock: 7,
    sizes: [
      { value: 'S', products: 4 },
      { value: 'M', products: 6 },
    ],
    colors: [{ value: 'Rosa', products: 5 }],
    materials: [{ value: 'Algodón', products: 9 }],
    seasons: [{ value: 'SUMMER', products: 9 }],
    audiences: [
      { value: 'WOMEN', products: 8 },
      { value: 'MEN', products: 4 },
      { value: 'UNISEX', products: 3 },
    ],
    prices: [
      { priceCents: 1_200_000, products: 4 },
      { priceCents: 2_000_000, products: 3 },
      { priceCents: 3_450_050, products: 2 },
    ],
    ...overrides,
  });
}

/** The cart of a visitor without one, which the header of every public page reads (UC-08). */
export const NO_CART = answer(200, { items: [], subtotalCents: 0, discountCents: 0, totalCents: 0 });

/** Nobody signed in: what the header of every public page reads from GET /api/account/me (UC-19). */
export const SIGNED_OUT = answer(401);

/**
 * A GET stub that also answers the header's questions: who is signed in (signed out, unless told otherwise) and which
 * audiences have products (all, T-E1-32), so the stub's own answers are left for the page.
 */
export function withHeader(
  get: (path: string, init?: never) => Promise<unknown>,
  account: unknown = SIGNED_OUT,
  filters: unknown = filterOptions(),
): never {
  return ((path: string, init?: never) => {
    if (path === '/api/account/me') {
      return Promise.resolve(account);
    }
    return path === '/api/catalog/filters' ? Promise.resolve(filters) : get(path, init);
  }) as never;
}

interface CatalogAnswers {
  /** Answers of GET /api/catalog/products in call order; the last one repeats. */
  listings: unknown[];
  /** Answer of GET /api/catalog/filters. */
  filters?: unknown;
  /** Answer of GET /api/catalog/filters/counts: unavailable unless told, so the panel works without counts. */
  counts?: unknown;
  /** Answer of GET /api/catalog/suggestions, or a function of the text. */
  suggestions?: unknown;
  /** Answer of GET /api/catalog/categories. */
  categories?: unknown;
  /** Answer of GET /api/cart. */
  cart?: unknown;
  /** Answer of GET /api/home/banner: none published unless told otherwise. */
  banner?: unknown;
  /** Answer of GET /api/shipping/rates, which the header's free-shipping strip reads (UC-31): none unless told. */
  shippingRates?: unknown;
  /** Answer of GET /api/checkout/payment-providers, which the footer reads (UC-31): MercadoPago only unless told. */
  paymentProviders?: unknown;
  /** Answer of GET /api/catalog/size-guides (T-E7-29): none unless told. */
  sizeGuides?: unknown;
  /**
   * The totals of the listings filtered by one audience (T-E7-85, the home's audience counts), by audience: such a
   * listing is then answered with that total instead of taking its turn in `listings`.
   */
  audienceTotals?: Partial<Record<Audience, number>>;
  /** Answer of GET /api/home/adults-photo (T-E7-156): the store's own photo unless told otherwise. */
  adultsPhoto?: unknown;
  /** Answer of GET /api/catalog/categories/cards (T-E7-155): none unless told. */
  cards?: unknown;
}

/** Serves the catalog GET calls by path, so the listing and the filter options can load in any order. */
export function stubCatalogApi({
  listings,
  filters = filterOptions(),
  counts = answer(503),
  suggestions = suggested([]),
  categories = shopCategories([]),
  cart = NO_CART,
  banner = answer(204),
  shippingRates = NO_SHIPPING_RATES,
  paymentProviders = MERCADOPAGO_ONLY,
  sizeGuides = answer(200, { items: [] }),
  audienceTotals,
  adultsPhoto = answer(204),
  cards = categoryCards([]),
}: CatalogAnswers): MockInstance {
  const queue = [...listings];
  return vi.spyOn(api, 'GET').mockImplementation(withHeader((path: string, init?: { params?: { query?: { q?: string; audience?: string[] } } }) => {
    const audiences = init?.params?.query?.audience;
    const total = audiences === undefined ? undefined : audienceTotals?.[audiences.includes('KIDS') ? 'KIDS' : 'ADULTS'];
    if (path === '/api/catalog/products' && total !== undefined) {
      return Promise.resolve(listed([], false, total));
    }
    if (path === '/api/catalog/filters/counts') {
      return Promise.resolve(counts);
    }
    if (path === '/api/catalog/suggestions') {
      return Promise.resolve(
        typeof suggestions === 'function' ? (suggestions as (q: string) => unknown)(init?.params?.query?.q ?? '') : suggestions,
      );
    }
    if (path === '/api/catalog/categories') {
      return Promise.resolve(categories);
    }
    if (path === '/api/catalog/categories/cards') {
      return Promise.resolve(cards);
    }
    if (path === '/api/cart') {
      return Promise.resolve(cart);
    }
    if (path === '/api/home/adults-photo') {
      return Promise.resolve(adultsPhoto);
    }
    if (path === '/api/home/banner') {
      return Promise.resolve(banner);
    }
    if (path === SHIPPING_RATES_PATH) {
      return Promise.resolve(shippingRates);
    }
    if (path === PAYMENT_PROVIDERS_PATH) {
      return Promise.resolve(paymentProviders);
    }
    if (path === '/api/catalog/size-guides') {
      return Promise.resolve(sizeGuides);
    }
    const next = queue.length > 1 ? queue.shift() : queue[0];
    return Promise.resolve(next);
  }, SIGNED_OUT, filters));
}

export function suggested(items: ListItem[]) {
  return answer(200, { items: items.map(({ slug, name, image, fromPriceCents, priceVaries, soldOut }) => ({ slug, name, image, fromPriceCents, priceVaries, soldOut })) });
}

export function shopCategories(items: { slug: string; name: string }[]) {
  return answer(200, { items });
}

type CardResponse = components['schemas']['CategoryCardResponse'];
/** The generated type leaves out that the photo can be null. */
type CardBody = Omit<CardResponse, 'photo'> & { photo?: CardResponse['photo'] | null };

/** The card of a category: 8 products and its photo, named after its slug, unless told otherwise (T-E7-155). */
export function categoryCard(slug: string, overrides: CardBody = {}): CardBody {
  return { slug, name: `Categoría ${slug}`, products: 8, photo: product(slug).image ?? null, photoSoldOut: false, ...overrides };
}

export function categoryCards(items: CardBody[]) {
  return answer(200, { items });
}

/** The query sent with each call to the given path, in call order. */
export function queriesTo(get: MockInstance, path: string): unknown[] {
  return get.mock.calls
    .filter((call) => call[0] === path)
    .map((call) => (call[1] as { params: { query: unknown } }).params.query);
}

export type DetailBody = components['schemas']['ProductDetailResponse'];
type DetailVariantBody = components['schemas']['VariantDetailResponse'];
type DetailImageBody = components['schemas']['DetailImageResponse'];

export function detailVariant(size: string, color: string, available: number, priceCents = 2_500_000): DetailVariantBody {
  return { id: `${size}-${color}`, sku: `PP-${size}${color.toUpperCase()}`, size, color, priceCents, available };
}

export function detailImage(name: string, color: string | null): DetailImageBody {
  return {
    color,
    placeholder: 'data:image/webp;base64,AAAA',
    files: [
      { width: 400, url: `/media/${name}-400.webp` },
      { width: 800, url: `/media/${name}-800.webp` },
      { width: 1200, url: `/media/${name}-1200.webp` },
    ],
  };
}

/** A listed product with pink M in stock and light-blue M out of stock (the example of UC-03). */
export function productDetail(overrides: Partial<DetailBody> = {}): DetailBody {
  return {
    id: '7d1c2e4a-5b6f-4c3d-8e9f-0a1b2c3d4e5f',
    slug: 'luna',
    name: 'Pijama Luna',
    category: { slug: 'pijamas-largos', name: 'Pijamas largos' },
    description: 'Pijama largo de algodón.',
    material: 'Algodón',
    season: 'WINTER',
    audience: 'WOMEN',
    fromPriceCents: 2_500_000,
    sizes: ['M'],
    colors: ['Rosa', 'Celeste'],
    variants: [detailVariant('M', 'Rosa', 3), detailVariant('M', 'Celeste', 0)],
    images: [detailImage('frente', null), detailImage('rosa', 'Rosa'), detailImage('celeste', 'Celeste')],
    ...overrides,
  };
}

/** GET of the approved reviews below the product page (UC-24, T-E5-07). */
export const REVIEWS_PATH = '/api/catalog/products/{slug}/reviews';

/** A product without approved reviews. */
export const NO_REVIEWS = answer(200, { average: null, count: 0, reviews: [] });

/** GETs of the purchase summary below the add to cart (RNF-31.6, T-E5-12). */
export const SHIPPING_RATES_PATH = '/api/shipping/rates';
export const PAYMENT_PROVIDERS_PATH = '/api/checkout/payment-providers';

/** No province with shipping yet, and no free shipping. */
export const NO_SHIPPING_RATES = answer(200, { zones: [], freeShippingThresholdCents: null });

/** MODO switched off. */
export const MERCADOPAGO_ONLY = answer(200, { providers: ['MERCADOPAGO'] });

/**
 * The reads of the header and the footer besides the account (UC-08, UC-31): an empty cart, no free shipping and
 * MercadoPago only; undefined otherwise.
 */
export function headerRead(path: string): unknown {
  if (path === '/api/cart') {
    return NO_CART;
  }
  if (path === PAYMENT_PROVIDERS_PATH) {
    return MERCADOPAGO_ONLY;
  }
  return path === SHIPPING_RATES_PATH ? NO_SHIPPING_RATES : undefined;
}

/** The answer of a purchase-summary read, or undefined for any other path. */
export function purchaseInfo(path: string): unknown {
  if (path === SHIPPING_RATES_PATH) {
    return NO_SHIPPING_RATES;
  }
  return path === PAYMENT_PROVIDERS_PATH ? MERCADOPAGO_ONLY : undefined;
}

/** The product page's own reads: no approved reviews below it, the purchase summary, and {@code detail}. */
export function detailOrNoReviews(path: string, detail: unknown = answer(200, productDetail())): unknown {
  return path === REVIEWS_PATH ? NO_REVIEWS : (purchaseInfo(path) ?? detail);
}
