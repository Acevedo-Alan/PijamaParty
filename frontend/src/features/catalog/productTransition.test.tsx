import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api/client.ts';
import { es } from '../../i18n/es.ts';
import { detailOrNoReviews, listed, product, stubCatalogApi, withHeader } from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';
import productDetailCss from './productDetail.css?raw';
import { PREFETCH_HOVER_MS } from './usePrefetchProduct.ts';

/**
 * A memory router has no window, so it never starts a view transition: the store is told it is going to this path,
 * as the router's own hook says while a transition to it runs.
 */
const transition = vi.hoisted(() => ({ to: null as string | null }));
vi.mock('react-router', async (original) => {
  const actual = await original<typeof import('react-router')>();
  return { ...actual, useViewTransitionState: (to: string) => to === transition.to };
});

const named = () => [...document.querySelectorAll<HTMLElement>('*')].filter((element) => element.style.viewTransitionName !== '');

describe('the card photo travels to the product page (T-E7-90)', () => {
  afterEach(() => {
    transition.to = null;
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('given the listing, when the store goes to one product, then only that card\'s photo takes the name', async () => {
    transition.to = '/producto/rosa';
    stubCatalogApi({ listings: [listed([product('rosa'), product('celeste')])] });

    renderRoute('/');

    const card = await screen.findByRole('link', { name: /Pijama rosa/i });
    expect(named()).toEqual([card.querySelector('.card-media')]);
    expect(named()[0]?.style.viewTransitionName).toBe('product-photo');
  });

  it('given no transition, when the listing shows, then no card is named', async () => {
    stubCatalogApi({ listings: [listed([product('rosa')])] });

    renderRoute('/');

    await screen.findByRole('link', { name: /Pijama rosa/i });
    expect(named()).toEqual([]);
  });

  it('given the product page the store goes to, when it shows, then its main photo takes the name and its own cards do not', async () => {
    transition.to = '/producto/luna';
    vi.spyOn(api, 'GET').mockImplementation(withHeader((path: string) => Promise.resolve(detailOrNoReviews(path))));

    renderRoute('/producto/luna');

    await screen.findByRole('heading', { level: 1 });
    await screen.findByRole('region', { name: es.product.gallery });
    const photos = named();
    expect(photos).toHaveLength(1);
    expect(photos[0]).toHaveClass('pdp-image-frame');
  });

  it('given its styles, when read, then only the photo travels, the page keeps its own entrance, and reduced motion stops it', () => {
    expect(productDetailCss).toMatch(/::view-transition-old\(root\),\s*::view-transition-new\(root\) \{\s*animation: none;/);
    expect(productDetailCss).toMatch(/::view-transition-group\(product-photo\) \{[^}]*animation-duration: var\(--dur-panel\);/);
    expect(productDetailCss).toMatch(
      /@media \(prefers-reduced-motion: reduce\) \{\s*::view-transition-group\(\*\),\s*::view-transition-old\(\*\),\s*::view-transition-new\(\*\) \{\s*animation: none !important;/,
    );
  });
});

describe('the product page is read ahead (T-E7-90)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  const detailReads = (get: { mock: { calls: unknown[][] } }) =>
    get.mock.calls.filter((call) => call[0] === '/api/catalog/products/{slug}');

  it('given a mouse resting on a card for 80 ms, when it rests, then the product is asked for; a sweep asks for nothing', async () => {
    const get = stubCatalogApi({ listings: [listed([product('rosa'), product('celeste')])] });
    renderRoute('/');
    const rosa = await screen.findByRole('link', { name: /Pijama rosa/i });
    const celeste = screen.getByRole('link', { name: /Pijama celeste/i });
    vi.useFakeTimers();

    fireEvent.pointerEnter(celeste, { pointerType: 'mouse' });
    vi.advanceTimersByTime(PREFETCH_HOVER_MS - 20);
    fireEvent.pointerLeave(celeste, { pointerType: 'mouse' });
    fireEvent.pointerEnter(rosa, { pointerType: 'mouse' });
    vi.advanceTimersByTime(PREFETCH_HOVER_MS);
    vi.useRealTimers();

    // The request goes after the early answer is checked, a tick later.
    await vi.waitFor(() => {
      expect(detailReads(get)).toHaveLength(1);
    });
    expect(detailReads(get)).toEqual([['/api/catalog/products/{slug}', expect.objectContaining({ params: { path: { slug: 'rosa' } } })]]);
  });

  it('given a finger, when it touches a card, then the product is asked for at once', async () => {
    const get = stubCatalogApi({ listings: [listed([product('rosa')])] });
    renderRoute('/');
    const rosa = await screen.findByRole('link', { name: /Pijama rosa/i });

    fireEvent.pointerDown(within(rosa).getByRole('heading'), { pointerType: 'touch' });

    await vi.waitFor(() => {
      expect(detailReads(get)).toHaveLength(1);
    });
  });

  it('given a product read a moment ago, when its card is touched again, then it is not asked again', async () => {
    // The listing, and a product page for any product: the read ahead keeps a good answer, fresh for a minute.
    const get = vi.spyOn(api, 'GET').mockImplementation(withHeader((path: string) =>
      Promise.resolve(path === '/api/catalog/products' ? listed([product('rosa')]) : detailOrNoReviews(path))));
    renderRoute('/');
    const rosa = await screen.findByRole('link', { name: /Pijama rosa/i });

    fireEvent.pointerDown(rosa, { pointerType: 'touch' });
    await vi.waitFor(() => {
      expect(detailReads(get)).toHaveLength(1);
    });
    fireEvent.pointerDown(rosa, { pointerType: 'touch' });
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(detailReads(get)).toHaveLength(1);
  });
});
