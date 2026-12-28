import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { es } from '../../i18n/es.ts';
import { answer, listed, product, queriesTo, stubCatalogApi, suggested } from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';
import { POPULAR_SEARCHES } from './popularSearches.ts';
import { readRecentSearches, rememberSearch } from './recentSearches.ts';

const SUGGESTIONS = '/api/catalog/suggestions';
const messages = es.search;

const field = () => screen.getByRole('combobox', { name: messages.label });
const dialog = () => screen.getByRole('dialog', { name: messages.title });

async function openSearch() {
  await userEvent.click(screen.getByRole('button', { name: messages.open }));
}

/** Its products answer to every text, unless told otherwise. */
async function openWith(items = [product('luna'), product('sol')], suggestions: unknown = suggested(items)) {
  const get = stubCatalogApi({ listings: [listed([])], suggestions });
  const { router } = renderRoute('/');
  await openSearch();
  return { get, router };
}

describe('search dialog (UC-26, T-E1-35)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given the button, when pressed, then a dialog opens with its field focused, popular searches and the sections of the store', async () => {
    const { router } = await openWith();

    expect(field()).toHaveFocus();
    expect(field()).toHaveAttribute('aria-expanded', 'false');
    for (const text of POPULAR_SEARCHES) {
      expect(await within(dialog()).findByRole('link', { name: text })).toBeInTheDocument();
    }
    expect(within(dialog()).queryByRole('heading', { name: messages.recent })).not.toBeInTheDocument();
    const sections = within(within(dialog()).getByRole('navigation', { name: messages.sections }));
    await userEvent.click(sections.getByRole('link', { name: es.header.seasonShort }));

    expect(router.state.location.search).toBe('?temporada=verano');
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: messages.title })).not.toBeInTheDocument();
    });
  });

  it('given 2 characters typed, when the visitor pauses, then one request is made and each product shows photo, name, price and stock', async () => {
    const { get } = await openWith([product('luna'), { slug: 'sol', name: 'Pijama sol', fromPriceCents: 1_234_500, priceVaries: true, soldOut: true }]);

    await userEvent.type(field(), 'p');
    expect(queriesTo(get, SUGGESTIONS)).toEqual([]);
    await userEvent.type(field(), 'ija');

    const options = await within(dialog()).findAllByRole('option');
    expect(options.map((option) =>
        [...option.querySelectorAll('.search-name, .search-price, .search-sold-out')].map(({ textContent }) =>
          textContent.replaceAll('\u00a0', ' '),
        ),
      ),
    ).toEqual([
      ['Pijama Luna', '$ 12.345'],
      ['Pijama Sol', 'Desde $ 12.345', messages.soldOut],
    ]);
    const photo = options[0]?.querySelector('img');
    expect(photo).toHaveAttribute('loading', 'lazy');
    expect(photo).toHaveAttribute('width', '56');
    expect(photo).toHaveAttribute('height', '56');
    expect(field()).toHaveAttribute('aria-expanded', 'true');
    expect(field()).toHaveAttribute('aria-controls', within(dialog()).getByRole('listbox').id);
    expect(within(dialog()).getByRole('status')).toHaveTextContent(messages.found(2));
    expect(queriesTo(get, SUGGESTIONS)).toEqual([{ q: 'pija' }]);
  });

  it('given a request on its way, when the text changes, then it is cancelled', async () => {
    const signals: AbortSignal[] = [];
    const { get } = await openWith();
    const stubbed = get.getMockImplementation() as (path: string, init?: { signal?: AbortSignal }) => unknown;
    get.mockImplementation((path: string, init?: { signal?: AbortSignal }) => {
      if (path !== SUGGESTIONS) {
        return stubbed(path, init);
      }
      if (init?.signal) {
        signals.push(init.signal);
      }
      return new Promise(() => undefined);
    });

    await userEvent.type(field(), 'luna');
    await waitFor(() => {
      expect(signals).toHaveLength(1);
    });
    expect(dialog().querySelector('.search-skeleton')).toBeInTheDocument();
    await userEvent.type(field(), 's');

    await waitFor(() => {
      expect(signals).toHaveLength(2);
    });
    expect(signals[0]?.aborted).toBe(true);
    expect(signals[1]?.aborted).toBe(false);
  });

  it('given products, when one is clicked, then its page opens and the text is remembered', async () => {
    const { router } = await openWith();

    await userEvent.type(field(), 'luna');
    await userEvent.click(await screen.findByText('Pijama Luna'));

    expect(router.state.location.pathname).toBe('/producto/luna');
    expect(readRecentSearches()).toEqual(['luna']);
  });

  it('given products, when the arrows highlight one and Enter is pressed, then that product opens', async () => {
    const { router } = await openWith();

    await userEvent.type(field(), 'pijama');
    const [first, second] = await screen.findAllByRole('option');
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');
    expect(first).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{ArrowUp}');

    expect(second).toHaveAttribute('aria-selected', 'true');
    expect(field()).toHaveAttribute('aria-activedescendant', second?.id);
    expect(field()).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(router.state.location.pathname).toBe('/producto/sol');
  });

  it('given a text, when Enter is pressed or every result is asked for, then the results page opens', async () => {
    const { router } = await openWith();

    await userEvent.type(field(), '  pijama de algodón {Enter}');
    expect(router.state.location.pathname).toBe('/buscar');
    expect(new URLSearchParams(router.state.location.search).get('q')).toBe('pijama de algodón');

    await openSearch();
    expect(field()).toHaveValue('pijama de algodón');
    await userEvent.clear(field());
    await userEvent.type(field(), 'luna');
    await userEvent.click(await screen.findByRole('link', { name: messages.allResults }));
    expect(new URLSearchParams(router.state.location.search).get('q')).toBe('luna');
    expect(readRecentSearches()).toEqual(['luna', 'pijama de algodón']);
  });

  it('given a single character, when Enter is pressed, then nothing happens', async () => {
    const { get, router } = await openWith();

    await userEvent.type(field(), 'p{Enter}');

    expect(router.state.location.pathname).toBe('/');
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(queriesTo(get, SUGGESTIONS)).toEqual([]);
  });

  it('given nothing found, when shown, then it says so and offers the popular searches', async () => {
    await openWith([]);

    await userEvent.type(field(), 'zzz');

    expect(await screen.findByText(messages.nothing('zzz'))).toBeInTheDocument();
    expect(within(dialog()).getByRole('status')).toHaveTextContent(messages.found(0));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await userEvent.click(within(dialog()).getByRole('link', { name: POPULAR_SEARCHES[1] ?? '' }));
    expect(readRecentSearches()).toEqual([POPULAR_SEARCHES[1]]);
  });

  it('given a failed request, when retried, then the products appear; meanwhile Enter still works', async () => {
    const { get } = await openWith([], answer(500));

    await userEvent.type(field(), 'luna');
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent(messages.loadError);
    const stubbed = get.getMockImplementation() as (path: string, init?: unknown) => unknown;
    get.mockImplementation((path: string, init?: unknown) =>
      path === SUGGESTIONS ? Promise.resolve(suggested([product('luna')])) : stubbed(path, init),
    );
    await userEvent.click(screen.getByRole('button', { name: messages.retry }));

    expect(await screen.findByRole('option')).toHaveTextContent('Pijama Luna');
  });

  it('given past searches, when the dialog opens, then they can be repeated, deleted one by one or all', async () => {
    for (const text of ['uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'SÉIS']) {
      rememberSearch(text);
    }
    await openWith();

    const names = () => [...dialog().querySelectorAll('.search-recent a')].map((link) => link.textContent);
    await screen.findByRole('heading', { name: messages.recent });
    expect(names()).toEqual(['SÉIS', 'cinco', 'cuatro', 'tres', 'dos']);
    await userEvent.click(screen.getByRole('button', { name: messages.forget('cuatro') }));
    expect(names()).toEqual(['SÉIS', 'cinco', 'tres', 'dos']);
    await userEvent.click(screen.getByRole('button', { name: messages.forgetAll }));

    expect(screen.queryByRole('heading', { name: messages.recent })).not.toBeInTheDocument();
    expect(readRecentSearches()).toEqual([]);
  });

  it('given a popular search among the past ones, when the dialog opens, then it shows once, until it is deleted (T-E1-38)', async () => {
    rememberSearch('kitty');
    await openWith();
    await screen.findByRole('heading', { name: messages.recent });

    expect(within(dialog()).queryByRole('link', { name: 'Kitty' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: messages.forget('kitty') }));

    expect(within(dialog()).getByRole('link', { name: 'Kitty' })).toBeInTheDocument();
  });

  it('given a typed text, when its "×" is pressed, then the field empties and keeps the focus (T-E1-38)', async () => {
    await openWith();
    expect(screen.queryByRole('button', { name: messages.clear })).not.toBeInTheDocument();
    expect(field()).toHaveAttribute('inputmode', 'search');
    expect(field()).toHaveAttribute('autocapitalize', 'off');

    await userEvent.type(field(), 'l');
    await userEvent.click(screen.getByRole('button', { name: messages.clear }));

    expect(field()).toHaveValue('');
    expect(field()).toHaveFocus();
  });

  it('given the newest products, when the dialog opens, then up to 6 with stock show last, asked for only then (T-E1-38)', async () => {
    const get = stubCatalogApi({
      listings: [listed([product('agotado', { soldOut: true }), ...Array.from({ length: 8 }, (_, index) => product(`n${String(index)}`))])],
    });
    renderRoute('/preguntas-frecuentes');
    await screen.findByRole('heading', { level: 1 });
    const asked = () => get.mock.calls.filter(([path]) => path === '/api/catalog/products').length;
    expect(asked()).toBe(0);

    await openSearch();

    const row = (await within(dialog()).findByRole('heading', { name: es.catalog.newest })).closest('section') as HTMLElement;
    await waitFor(() => {
      expect(within(row).getAllByRole('link')).toHaveLength(6);
    });
    expect(within(row).queryByRole('link', { name: /agotado/i })).not.toBeInTheDocument();
    expect(row.parentElement?.lastElementChild).toBe(row);
    expect(asked()).toBe(1);
  });

  it('given a browser that refuses its storage, when searching, then the search works without memory', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('refused');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('refused');
    });
    const { router } = await openWith();

    await userEvent.type(field(), 'luna{Enter}');

    expect(router.state.location.pathname).toBe('/buscar');
  });

  it('given the dialog, when Escape or the close button is pressed, then it goes away with what was typed', async () => {
    await openWith();

    await userEvent.type(field(), 'luna');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: messages.title })).not.toBeInTheDocument();
    await openSearch();
    expect(field()).toHaveValue('');
    await userEvent.click(within(dialog()).getByRole('button', { name: messages.close }));

    expect(screen.queryByRole('dialog', { name: messages.title })).not.toBeInTheDocument();
  });
});
