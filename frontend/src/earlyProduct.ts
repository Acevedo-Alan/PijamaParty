/**
 * T-E6-02 (RNF-11): its own tiny entry of index.html, run while the app's bundle is still downloading. On a product
 * page it asks for the product right away and, as soon as the answer arrives, asks the browser to load the gallery's
 * first photo, which is the page's largest paint: the photo no longer waits for the app to download, run and draw
 * the gallery. The app takes the answer in `fetchProductDetail`; without it, the app asks itself.
 * T-E6-32: the same for the pages that list products: a category, a search and the home page opened with filters ask for
 * their first page of products and preload its first photos; the home page asks for its banner, so what goes under it
 * finds its place at once.
 * It imports nothing, so it stays one small file that never waits for another.
 */
export interface EarlyProduct {
  slug: string;
  response: Promise<Response>;
}

/** The first page of a listing: the API query it asked for, as `URLSearchParams` writes it, and its answer. */
export interface EarlyListing {
  query: string;
  response: Promise<Response>;
}

declare global {
  interface Window {
    earlyProduct?: EarlyProduct | undefined;
    earlyListing?: EarlyListing | undefined;
    earlyBanner?: Promise<Response> | undefined;
  }
}

/** The `sizes` of the gallery's main photo, the same as ProductGallery.tsx (a test keeps them equal). */
export const MAIN_PHOTO_SIZES = '(min-width: 1180px) 540px, (min-width: 860px) calc(50vw - 58px), calc(100vw - 72px)';

/** The time limit of api/timeLimit.ts, repeated here because this file imports nothing (a test keeps them equal). */
export const EARLY_LIMIT_MS = 15_000;

interface PhotoFile {
  width?: number;
  url?: string;
}

interface PhotoAnswer {
  colors?: string[];
  images?: { color?: string; files?: PhotoFile[] }[];
}

/**
 * The files of the photo the gallery shows first, as an `srcset` (smallest first, as the page writes it): the first
 * photo of the only color when the product has one, since the page picks it, or else the first photo.
 */
export function firstPhotoSrcSet(product: PhotoAnswer): { src: string; srcSet: string } | undefined {
  const only = product.colors?.length === 1 ? product.colors[0] : undefined;
  const images = product.images ?? [];
  const image = images.find((candidate) => candidate.color === only) ?? images[0];
  const files = (image?.files ?? [])
    .filter((file): file is { width: number; url: string } => file.width !== undefined && file.url !== undefined)
    .toSorted((a, b) => a.width - b.width);
  const smallest = files[0];
  return smallest === undefined
    ? undefined
    : { src: smallest.url, srcSet: files.map((file) => `${file.url} ${String(file.width)}w`).join(', ') };
}

/** The `sizes` of a card's photo in the grid, the same as ProductCard.tsx (a test keeps them equal). */
export const CARD_PHOTO_SIZES = '(min-width: 980px) 260px, (min-width: 640px) calc(33vw - 60px), calc(50vw - 48px)';

/** The cards whose photo comes first, as HIGH_PRIORITY_CARDS of ProductListing.tsx (a test keeps them equal). */
export const EARLY_CARD_PHOTOS = 2;

/** The values of the address (listingCriteria.ts) as the API names them; the tests compare both readings. */
const ADULTS = ['WOMEN', 'MEN', 'UNISEX'];
const KIDS = ['KIDS'];
/** T-E7-156: the pages of the audiences (audience.ts). */
const AUDIENCE_PAGES: Record<string, string[]> = { adultos: ADULTS, ninos: KIDS };
const FILTERS: [key: string, name: string, values?: Record<string, string[]>][] = [
  ['talle', 'size'],
  ['color', 'color'],
  ['material', 'material'],
  ['temporada', 'season', { verano: ['SUMMER'], 'media-estacion': ['MID_SEASON'], invierno: ['WINTER'] }],
  ['publico', 'audience', { ...AUDIENCE_PAGES, mujer: ADULTS, hombre: ADULTS, unisex: ADULTS, infantil: KIDS }],
];
const SORTS: Record<string, string> = { novedades: 'NEWEST', 'menor-precio': 'PRICE_ASC', 'mayor-precio': 'PRICE_DESC' };

/**
 * The API query of the first page of products that an address lists; undefined when it lists none first (the home page
 * without filters starts with its carousel). The app asks for the same query: when a rare address makes both differ,
 * the app does not take this answer and asks itself.
 */
export function earlyListingQuery(pathname: string, search: string): string | undefined {
  const params = new URLSearchParams(search);
  const category = /^\/categoria\/([^/]+)\/?$/.exec(pathname)?.[1];
  const searching = /^\/buscar\/?$/.test(pathname);
  const audience = AUDIENCE_PAGES[/^\/([a-z]+)\/?$/.exec(pathname)?.[1] ?? ''];
  if (category === undefined && !searching && audience === undefined && pathname !== '/') {
    return undefined;
  }
  const query = new URLSearchParams();
  if (searching) {
    const text = (params.get('q') ?? '').trim();
    if (text.length < 2 || text.length > 100) {
      return undefined;
    }
    query.set('q', text);
  }
  if (category !== undefined) {
    query.set('category', decodeURIComponent(category));
  }
  for (const [key, name, values] of FILTERS) {
    // The page's audience is the only one it lists.
    const asked =
      name === 'audience' && audience !== undefined
        ? audience
        : params.getAll(key).flatMap((value) => (values === undefined ? value : (values[value] ?? [])));
    for (const value of new Set(asked)) {
      if (value !== '') {
        query.append(name, value);
      }
    }
  }
  for (const [key, name] of [['precio-desde', 'minPrice'], ['precio-hasta', 'maxPrice']] as const) {
    const pesos = params.get(key);
    if (pesos !== null && /^\d{1,9}$/.test(pesos)) {
      query.set(name, String(Number(pesos) * 100));
    }
  }
  if (params.get('stock') === 'si') {
    query.set('inStock', 'true');
  }
  const sort = SORTS[params.get('orden') ?? ''];
  if (sort !== undefined && (searching || sort !== 'NEWEST')) {
    query.set('sort', sort);
  }
  if (pathname === '/' && query.toString() === '') {
    return undefined;
  }
  query.set('page', '0');
  return query.toString();
}

function preloadPhoto(photo: { src: string; srcSet: string }, sizes: string): void {
  const link = document.createElement('link');
  link.rel = 'preload';
  link.as = 'image';
  link.href = photo.src;
  link.setAttribute('imagesrcset', photo.srcSet);
  link.setAttribute('imagesizes', sizes);
  link.setAttribute('fetchpriority', 'high');
  document.head.append(link);
}

function preloadCardPhotos(response: Response): void {
  response
    .clone()
    .json()
    .then((page: { items?: { image?: { files?: PhotoFile[] } | null }[] }) => {
      for (const { image } of (page.items ?? []).slice(0, EARLY_CARD_PHOTOS)) {
        const photo = firstPhotoSrcSet({ images: image ? [image] : [] });
        if (photo !== undefined) {
          preloadPhoto(photo, CARD_PHOTO_SIZES);
        }
      }
    })
    .catch(() => undefined);
}

/** A request with the app's own time limit. */
function ask(url: string): Promise<Response> {
  const limit = new AbortController();
  setTimeout(() => {
    limit.abort(new DOMException('No answer in time', 'TimeoutError'));
  }, EARLY_LIMIT_MS);
  return fetch(url, { credentials: 'same-origin', signal: limit.signal });
}

function preloadFirstPhoto(response: Response): void {
  // Cloned here, before the app reads the same answer.
  response
    .clone()
    .json()
    .then((product: PhotoAnswer) => {
      const photo = firstPhotoSrcSet(product);
      if (photo !== undefined) {
        preloadPhoto(photo, MAIN_PHOTO_SIZES);
      }
    })
    .catch(() => undefined);
}

const match = /^\/producto\/([^/]+)\/?$/.exec(window.location.pathname);
if (match?.[1] !== undefined) {
  try {
    const slug = decodeURIComponent(match[1]);
    const response = ask(`/api/catalog/products/${encodeURIComponent(slug)}`);
    window.earlyProduct = { slug, response };
    response.then((answer) => {
      if (answer.ok) {
        preloadFirstPhoto(answer);
      }
    }, () => undefined);
  } catch {
    // A malformed address: the app answers it as it always did.
    window.earlyProduct = undefined;
  }
}

if (window.location.pathname === '/') {
  window.earlyBanner = ask('/api/home/banner');
  window.earlyBanner.catch(() => undefined);
}

try {
  const query = earlyListingQuery(window.location.pathname, window.location.search);
  if (query !== undefined) {
    const response = ask(`/api/catalog/products?${query}`);
    window.earlyListing = { query, response };
    response.then((answer) => {
      if (answer.ok) {
        preloadCardPhotos(answer);
      }
    }, () => undefined);
  }
} catch {
  // A malformed address: the app answers it as it always did.
  window.earlyListing = undefined;
}
