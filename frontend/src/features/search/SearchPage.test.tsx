import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { es } from '../../i18n/es.ts';
import { listed, product, queriesTo, shopCategories, stubCatalogApi } from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';
import { chooseOption } from '../../test/storeSelect.ts';

const PRODUCTS = '/api/catalog/products';

describe('search results page (UC-26)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given a text in the URL, when the page opens, then its results come by relevance', async () => {
    const get = stubCatalogApi({ listings: [listed([product('luna')])] });

    renderRoute('/buscar?q=pijama+de+algod%C3%B3n');

    expect(await screen.findByRole('link', { name: /Pijama luna/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(es.search.resultsFor('pijama de algodón'));
    expect(queriesTo(get, PRODUCTS)).toEqual([{ q: 'pijama de algodón', page: 0 }]);
    expect(screen.getByRole('combobox', { name: es.sort.label })).toHaveTextContent(es.sort.RELEVANCE);
    expect(screen.getByText('pijama de algodón', { selector: '.search-field span' })).toBeInTheDocument();
  });

  it('given a search, when the sort and size M are chosen, then they apply together with the text', async () => {
    const get = stubCatalogApi({ listings: [listed([product('luna')])] });
    const { router } = renderRoute('/buscar?q=pijama');
    await screen.findByRole('link', { name: /Pijama luna/i });

    await chooseOption(screen.getByRole('combobox', { name: es.sort.label }), es.sort.NEWEST);
    await userEvent.click(screen.getByRole('button', { name: /^Talle/ }));
    const panel = screen.getByRole('dialog', { name: es.filters.title });
    const sizes = await within(panel).findByRole('group', { name: es.filters.size });
    await userEvent.click(within(sizes).getByRole('checkbox', { name: 'M' }));
    await userEvent.click(within(panel).getByRole('button', { name: es.filters.apply }));

    await waitFor(() => {
      expect(router.state.location.search).toBe('?q=pijama&talle=M&orden=novedades');
    });
    expect(queriesTo(get, PRODUCTS).at(-1)).toEqual({ q: 'pijama', size: ['M'], sort: 'NEWEST', page: 0 });
  });

  it('given a search with no results, when shown, then a message, links to the categories and "Lo más nuevo" appear', async () => {
    // The search first; "Lo más nuevo" asks only once nothing matched (T-E7-34).
    const get = stubCatalogApi({
      listings: [listed([]), listed([product('rosa')])],
      categories: shopCategories([
        { slug: 'verano', name: 'Verano' },
        { slug: 'invierno', name: 'Invierno' },
      ]),
    });

    renderRoute('/buscar?q=zzz');

    const message = await screen.findByText(es.search.noResults('zzz'));
    expect(message).toBeInTheDocument();
    // T-E7-49: the chibi wonders with its magnifier above the message, hidden from screen readers. It is lazy: its
    // place is kept until it arrives.
    await waitFor(() => {
      expect(message.previousElementSibling).toHaveClass('chibi');
    });
    const chibi = message.previousElementSibling;
    expect(chibi).toHaveAttribute('aria-hidden', 'true');
    expect(chibi).toHaveAttribute('data-mood', 'puzzled');
    expect(chibi).toHaveAttribute('data-pose', 'search');
    expect(chibi?.querySelector('.chibi-magnifier')).not.toBeNull();
    const links = within(screen.getByRole('navigation', { name: es.search.categories }));
    expect(await links.findByRole('link', { name: 'Verano' })).toHaveAttribute('href', '/categoria/verano');
    expect(links.getByRole('link', { name: 'Invierno' })).toHaveAttribute('href', '/categoria/invierno');
    expect(links.getByRole('link', { name: es.catalog.seeAll })).toHaveAttribute('href', '/');
    const newest = within(await screen.findByRole('region', { name: es.catalog.newest }));
    expect(newest.getByRole('link', { name: /Pijama rosa/i })).toHaveAttribute('href', '/producto/rosa');
    // NEWEST is the default sort, so the query leaves it out
    expect(queriesTo(get, '/api/catalog/products').at(-1)).toEqual({ page: 0 });
  });

  it('given filters with no matches, when shown, then they can be cleared keeping the text', async () => {
    stubCatalogApi({ listings: [listed([])] });
    const { router } = renderRoute('/buscar?q=pijama&talle=XL');

    await userEvent.click(await screen.findByRole('button', { name: es.catalog.clearFilters }));

    expect(router.state.location.search).toBe('?q=pijama');
  });

  it('given a text under 2 characters, when the page opens, then it asks for more and searches nothing', () => {
    const get = stubCatalogApi({ listings: [listed([])] });

    renderRoute('/buscar?q=+p+');

    expect(screen.getByText(es.search.tooShort)).toBeInTheDocument();
    expect(queriesTo(get, PRODUCTS)).toEqual([]);
  });

  it('given a text in the URL of the catalog, when it opens, then it lists without searching', async () => {
    const get = stubCatalogApi({ listings: [listed([product('luna')])] });

    renderRoute('/?q=pijama');

    await screen.findByRole('link', { name: /Pijama luna/i });
    expect(queriesTo(get, PRODUCTS)).toEqual([{ page: 0 }]);
  });
});
