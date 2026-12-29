import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api/client.ts';
import { CARD_PHOTO_SIZES, EARLY_CARD_PHOTOS, earlyListingQuery } from '../../earlyProduct.ts';
import { fetchProductPage, queryText, toQuery } from './catalogApi.ts';
import { AUDIENCE_PATHS, AUDIENCES } from './audience.ts';
import { fetchHomeBanner } from './homeBannerApi.ts';
import { NO_FILTERS, parseCriteria, withoutText } from './listingCriteria.ts';
import cardSource from './ProductCard.tsx?raw';
import listingSource from './ProductListing.tsx?raw';

/** What the app asks for at an address, as its pages do. */
function appQuery(pathname: string, search: string): string {
  const criteria = parseCriteria(new URLSearchParams(search));
  const audience = AUDIENCES.find((one) => AUDIENCE_PATHS[one] === pathname);
  if (audience !== undefined) {
    criteria.filters.audiences = [audience];
  }
  const category = /^\/categoria\/(.+)$/.exec(pathname)?.[1];
  return queryText(toQuery(category, pathname === '/buscar' ? criteria : withoutText(criteria), 0));
}

/** T-E6-32: the listing's first page and the banner, asked for before the app loads. */
describe('the early listing request', () => {
  it.each([
    ['/', '?temporada=verano'],
    ['/', '?talle=10&talle=M&color=Rosa&material=Algod%C3%B3n&publico=mujer&publico=infantil'],
    ['/', '?publico=adultos&publico=ninos&talle=M'],
    ['/', '?publico=hombre'],
    ['/adultos', ''],
    ['/adultos', '?talle=M&orden=menor-precio'],
    ['/ninos', '?publico=adultos'],
    ['/', '?orden=menor-precio'],
    ['/', '?precio-desde=1000&precio-hasta=25000&stock=si'],
    ['/categoria/pijamas-de-verano', ''],
    ['/categoria/pijamas', '?talle=S&orden=mayor-precio'],
    ['/buscar', '?q=pijama'],
    ['/buscar', '?q=Full+Print+-+Kitty+%C3%B1&orden=novedades&temporada=invierno'],
  ])('asks at %s%s for the same products as the app', (pathname, search) => {
    expect(earlyListingQuery(pathname, search)).toBe(appQuery(pathname, search));
  });

  it('asks for nothing at the home page without filters, at another page or for a text too short', () => {
    expect(earlyListingQuery('/', '')).toBeUndefined();
    expect(earlyListingQuery('/', '?utm_source=instagram')).toBeUndefined();
    expect(earlyListingQuery('/producto/luna', '')).toBeUndefined();
    expect(earlyListingQuery('/buscar', '?q=a')).toBeUndefined();
  });

  it('preloads the first photos in the sizes and number of the grid', () => {
    expect(cardSource).toContain(`'${CARD_PHOTO_SIZES}'`);
    expect(listingSource).toContain(`HIGH_PRIORITY_CARDS = ${String(EARLY_CARD_PHOTOS)};`);
  });
});

describe('the app with the early answers', () => {
  const criteria = { filters: { ...NO_FILTERS, sizes: ['M'] }, sort: 'NEWEST' as const };
  const page = (total: number) => ({ items: [], hasMore: false, total });

  afterEach(() => {
    window.earlyListing = undefined;
    window.earlyBanner = undefined;
    vi.restoreAllMocks();
  });

  function stubApi() {
    return vi.spyOn(api, 'GET').mockResolvedValue({ data: page(9), response: new Response(null, { status: 200 }) });
  }

  it('takes the page of its own query, once', async () => {
    window.earlyListing = { query: 'size=M&page=0', response: Promise.resolve(Response.json(page(3))) };
    const get = stubApi();

    await expect(fetchProductPage(undefined, criteria, 0)).resolves.toMatchObject({ total: 3 });
    expect(get).not.toHaveBeenCalled();
    await expect(fetchProductPage(undefined, criteria, 0)).resolves.toMatchObject({ total: 9 });
    expect(get).toHaveBeenCalledOnce();
  });

  it.each([
    ['another query', 'size=L&page=0', () => Promise.resolve(Response.json(page(3)))],
    ['a server error', 'size=M&page=0', () => Promise.resolve(new Response(null, { status: 503 }))],
    ['a failed request', 'size=M&page=0', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('asks itself after %s', async (_, query, response) => {
    window.earlyListing = { query, response: response() };
    window.earlyListing.response.catch(() => undefined);
    const get = stubApi();

    await expect(fetchProductPage(undefined, criteria, 0)).resolves.toMatchObject({ total: 9 });
    expect(get).toHaveBeenCalledOnce();
  });

  it('knows from the early answer that no banner is published', async () => {
    window.earlyBanner = Promise.resolve(new Response(null, { status: 204 }));
    const get = stubApi();

    await expect(fetchHomeBanner()).resolves.toBeNull();
    expect(get).not.toHaveBeenCalled();
  });
});
