import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { es } from '../../i18n/es.ts';
import { answer, categoryCard, categoryCards, listed, stubCatalogApi } from '../../test/catalogApi.ts';
import { contrast, resolve } from '../../test/designTokens.ts';
import { renderRoute } from '../../test/renderRoute.tsx';
import css from './categoryCards.css?raw';

const CARDS = '/api/catalog/categories/cards';
const cardsOf = (...slugs: string[]) => categoryCards(slugs.map((slug) => categoryCard(slug)));
const callsTo = (get: MockInstance, path: string) => get.mock.calls.filter((call) => call[0] === path).length;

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
    const get = stubCatalogApi({ listings: [listed([])], cards: cardsOf('a') });
    renderRoute('/');

    expect(within(await section()).getByTestId('category-placeholders').children).toHaveLength(8);
    expect(callsTo(get, CARDS)).toBe(0);
  });

  it('given ten categories, when it comes near the screen, then the first eight show, each one link named by its category, and "Ver todas" goes to the page', async () => {
    const slugs = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
    const get = stubCatalogApi({ listings: [listed([])], cards: cardsOf(...slugs) });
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

    await userEvent.click(within(home).getByRole('link', { name: 'Ver todas las categorías' }));
    expect(await screen.findByRole('heading', { level: 1, name: es.categories.title })).toBeInTheDocument();
    await waitFor(() => {
      expect(cards(screen.getByRole('main'))).toHaveLength(10);
    });
    // T-E7-155: one request for every card, which both pages share.
    expect(callsTo(get, CARDS)).toBe(1);
  });

  it('given a category sold out and one without photos, when the cards load, then the first shows its newest photo and the second is left out', async () => {
    stubCatalogApi({
      listings: [listed([])],
      cards: categoryCards([
        categoryCard('agotada', { photoSoldOut: true }),
        categoryCard('sin-foto', { photo: null }),
        categoryCard('a', { products: 1 }),
        ...['b', 'c'].map((slug) => categoryCard(slug)),
      ]),
    });
    renderRoute('/');
    const home = await section();
    comeNear();

    const card = await within(home).findByRole('link', { name: 'Categoría a' });
    expect(cardNames(cards(home))).toEqual(['Categoría agotada', 'Categoría a', 'Categoría b', 'Categoría c']);
    expect(card).toHaveAccessibleDescription('1 producto');
    expect(card.querySelector('img')).toHaveAttribute('src', '/media/a-400.webp');
    expect(within(home).getByRole('link', { name: 'Categoría agotada' }).querySelector('img')).toHaveAttribute('src', '/media/agotada-400.webp');
  });

  it('given fewer than four categories, when it loads, then there is no section', async () => {
    for (const answered of [cardsOf('a', 'b', 'c'), cardsOf()]) {
      stubCatalogApi({ listings: [listed([])], cards: answered });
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

describe('the section when its cards fail to load (T-E7-155)', () => {
  it.each([429, 500, 503])('given a %i, when it loads, then it says so instead of vanishing, and "Reintentar" brings the cards', async (status) => {
    stubCatalogApi({ listings: [listed([])], cards: answer(status) });
    renderRoute('/');
    const home = await section();
    comeNear();

    expect(await within(home).findByText(es.categories.loadError, undefined, { timeout: 4000 })).toBeInTheDocument();
    expect(within(home).getByRole('link', { name: 'Ver todas las categorías' })).toBeInTheDocument();
    stubCatalogApi({ listings: [listed([])], cards: cardsOf('a', 'b', 'c', 'd') });
    await userEvent.click(within(home).getByRole('button', { name: es.catalog.retry }));
    await waitFor(() => {
      expect(cards(home)).toHaveLength(4);
    });
  });
});

describe('every category at /categorias (UC-30, T-E7-153)', () => {
  it('given a category without photos, when the page opens, then it shows too', async () => {
    stubCatalogApi({
      listings: [listed([])],
      cards: categoryCards([categoryCard('sin-foto', { products: 1, photo: null }), categoryCard('medias')]),
    });
    renderRoute('/categorias');

    const bare = await screen.findByRole('link', { name: 'Categoría sin-foto' });
    expect(bare).toHaveAccessibleDescription('1 producto');
    expect(cardNames(cards(screen.getByRole('main')))).toEqual(['Categoría sin-foto', 'Categoría medias']);
    expect(bare.querySelector('img')).toBeNull();
  });

  it('given the categories unavailable, when the page opens, then it says so and offers to try again', async () => {
    stubCatalogApi({ listings: [listed([])], cards: answer(503) });
    renderRoute('/categorias');

    expect(await screen.findByText(es.categories.loadError)).toBeInTheDocument();
    stubCatalogApi({ listings: [listed([])], cards: cardsOf('a') });
    await userEvent.click(screen.getByRole('button', { name: es.catalog.retry }));
    expect(await screen.findByRole('link', { name: 'Categoría a' })).toBeInTheDocument();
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
