import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { es } from '../../i18n/es.ts';
import { answer, listed, product, queriesTo, shopCategories, stubCatalogApi } from '../../test/catalogApi.ts';
import { contrast, resolve } from '../../test/designTokens.ts';
import { renderRoute } from '../../test/renderRoute.tsx';
import css from './categoryCards.css?raw';

const PRODUCTS = '/api/catalog/products';
const named = (...slugs: string[]) => shopCategories(slugs.map((slug) => ({ slug, name: `Categoría ${slug}` })));
const ofCategories = (slugs: string[]) => Object.fromEntries(slugs.map((slug) => [slug, listed([product(slug)], false, 8)]));

let comeNear: () => void;

beforeEach(() => {
  const callbacks: IntersectionObserverCallback[] = [];
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: IntersectionObserverCallback) {
        callbacks.push(callback);
      }

      observe() {
        // The test reports the intersections.
      }

      disconnect() {
        // Nothing to release.
      }
    },
  );
  comeNear = () => {
    act(() => {
      for (const callback of callbacks) {
        callback([{ isIntersecting: true }] as never, {} as never);
      }
    });
  };
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const section = () => screen.findByRole('region', { name: es.home.categoriesTitle });
const cardNames = (links: HTMLElement[]) => links.map((link) => link.querySelector('.category-name')?.textContent);
const cards = (within_: HTMLElement) => within(within_).queryAllByRole('link').filter((link) => link.matches('.category-card'));

describe('"Comprá por categoría" on the home page (UC-30, T-E7-153)', () => {
  it('given the section far from the screen, when the home page loads, then nothing is asked for and eight places are kept', async () => {
    const get = stubCatalogApi({ listings: [listed([])], categories: named('a') });
    renderRoute('/');

    expect(within(await section()).getByTestId('category-placeholders').children).toHaveLength(8);
    expect(queriesTo(get, PRODUCTS).some((query) => 'category' in (query as object))).toBe(false);
  });

  it('given ten categories, when it comes near the screen, then the first eight show, each one link named by its category, and "Ver todas" goes to the page', async () => {
    const slugs = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
    const get = stubCatalogApi({ listings: [listed([])], categories: named(...slugs), categoryListings: ofCategories(slugs) });
    renderRoute('/');
    const home = await section();
    comeNear();

    const first = await within(home).findByRole('link', { name: 'Categoría a' });
    expect(cardNames(cards(home))).toEqual(slugs.slice(0, 8).map((slug) => `Categoría ${slug}`));
    expect(first).toHaveAttribute('href', '/categoria/a');
    expect(first).toHaveAccessibleDescription('8 productos');
    const photo = first.querySelector('img');
    expect(photo).toHaveAttribute('alt', '');
    expect(photo).toHaveAttribute('loading', 'lazy');
    expect(photo?.getAttribute('srcset')).toContain('/media/a-800.webp 800w');
    expect(queriesTo(get, PRODUCTS).filter((query) => 'category' in (query as object))).toHaveLength(8);

    await userEvent.click(within(home).getByRole('link', { name: 'Ver todas las categorías' }));
    expect(await screen.findByRole('heading', { level: 1, name: es.categories.title })).toBeInTheDocument();
    await waitFor(() => {
      expect(cards(screen.getByRole('main'))).toHaveLength(10);
    });
  });

  it('given an empty category, one without photos, one sold out and one whose newest is sold out, when the cards load, then the first two are left out, the third shows its newest photo and the last that of its newest one with stock', async () => {
    stubCatalogApi({
      listings: [listed([])],
      categories: named('vacia', 'sin-foto', 'agotada', 'mixta', 'b', 'c'),
      categoryListings: {
        vacia: listed([]),
        'sin-foto': listed([product('y', { image: null as never })]),
        agotada: listed([product('x', { soldOut: true }), product('z', { soldOut: true })]),
        mixta: listed([product('nuevo', { soldOut: true }), product('con-stock')]),
        ...ofCategories(['b', 'c']),
      },
    });
    renderRoute('/');
    const home = await section();
    comeNear();

    const card = await within(home).findByRole('link', { name: 'Categoría mixta' });
    expect(cardNames(cards(home))).toEqual(['Categoría agotada', 'Categoría mixta', 'Categoría b', 'Categoría c']);
    expect(within(home).getByRole('link', { name: 'Categoría mixta' })).toHaveAccessibleDescription('2 productos');
    expect(card.querySelector('img')).toHaveAttribute('src', '/media/con-stock-400.webp');
    expect(within(home).getByRole('link', { name: 'Categoría agotada' }).querySelector('img')).toHaveAttribute('src', '/media/x-400.webp');
  });

  it('given fewer than four categories with products, or the categories unavailable, when it loads, then there is no section', async () => {
    for (const categories of [named('a', 'b', 'c', 'vacia'), named(), answer(503)]) {
      stubCatalogApi({ listings: [listed([])], categories, categoryListings: ofCategories(['a', 'b', 'c']) });
      const { unmount } = renderRoute('/');
      await section();
      comeNear();
      await waitFor(() => {
        expect(screen.queryByRole('region', { name: es.home.categoriesTitle })).not.toBeInTheDocument();
      });
      unmount();
    }
  });
});

describe('every category at /categorias (UC-30, T-E7-153)', () => {
  it('given an empty category and one without photos, when the page opens, then only the empty one is left out', async () => {
    stubCatalogApi({
      listings: [listed([])],
      categories: named('vacia', 'sin-foto', 'medias'),
      categoryListings: { vacia: listed([]), 'sin-foto': listed([product('x', { image: null as never })]), medias: listed([product('m')]) },
    });
    renderRoute('/categorias');

    const bare = await screen.findByRole('link', { name: 'Categoría sin-foto' });
    expect(bare).toHaveAccessibleDescription('1 producto');
    expect(cardNames(cards(screen.getByRole('main')))).toEqual(['Categoría sin-foto', 'Categoría medias']);
    expect(bare.querySelector('img')).toBeNull();
  });

  it('given the categories unavailable, when the page opens, then it says so and offers to try again', async () => {
    stubCatalogApi({ listings: [listed([])], categories: answer(503) });
    renderRoute('/categorias');

    expect(await screen.findByText(es.categories.loadError)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: es.catalog.retry })).toBeInTheDocument();
  });
});

describe('the card (T-E7-153)', () => {
  it.each(['ink', 'sand-ink'])('given the card\'s paper, plain or tinted, when a text in --%s shows on it, then it keeps 4.5:1', (text) => {
    expect(css).toMatch(/\.category-card \{[^}]*background: var\(--card-paper\)/);
    expect(contrast(resolve(text), resolve('card-paper'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(resolve(text), resolve('rose-soft'))).toBeGreaterThanOrEqual(4.5);
  });

  it('given reduced motion, when the styles are read, then every move and fade is under no-preference', () => {
    const outside = css.replaceAll('\r\n', '\n').replace(/@media[^{]*prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/g, '');
    expect(outside).not.toMatch(/transition:|transform:/);
  });
});
