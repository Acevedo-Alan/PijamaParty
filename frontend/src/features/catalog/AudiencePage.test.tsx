import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { es } from '../../i18n/es.ts';
import { listed, product, queriesTo, stubCatalogApi } from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';

const PRODUCTS = '/api/catalog/products';

/** T-E7-156: /adultos and /ninos. */
describe('the page of an audience', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ['/adultos', 'Adultos', 'Pijamas para adultos', ['WOMEN', 'MEN', 'UNISEX']],
    ['/ninos', 'Niños', 'Pijamas para niños', ['KIDS']],
  ])('given %s, when it opens, then it has its name, its title and only its products, and the menu marks it', async (path, name, title, audience) => {
    const get = stubCatalogApi({ listings: [listed([product('rosa')])] });
    renderRoute(path);

    expect(await screen.findByRole('link', { name: /Pijama rosa/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name })).toBeInTheDocument();
    expect(document.title).toBe(`${title} | ${es.store.name}`);
    expect(queriesTo(get, PRODUCTS)).toEqual([{ audience, page: 0 }]);
    const nav = within(screen.getByRole('navigation', { name: es.header.navigation }));
    expect(nav.getByRole('link', { current: 'page' })).toHaveTextContent(name);
  });

  it('given a size in the address, when its chip is removed, then only the size goes: the audience is never a chip nor a filter to choose', async () => {
    const get = stubCatalogApi({ listings: [listed([product('rosa')])] });
    const { router } = renderRoute('/ninos?talle=M');

    const applied = await screen.findByRole('group', { name: es.filters.applied });
    expect(within(applied).queryByText('Niños')).not.toBeInTheDocument();
    const bar = within(screen.getByRole('group', { name: es.filters.bar }));
    expect(await bar.findByRole('button', { name: es.filters.color })).toBeInTheDocument();
    expect(bar.queryByRole('button', { name: es.filters.audience })).not.toBeInTheDocument();
    await userEvent.click(within(applied).getByRole('button', { name: es.filters.removeChip(es.filters.sizeChip('M')) }));

    await waitFor(() => {
      expect(queriesTo(get, PRODUCTS).at(-1)).toEqual({ audience: ['KIDS'], page: 0 });
    });
    expect(router.state.location.pathname + router.state.location.search).toBe('/ninos');
  });

  it('given an audience without products, when "Ver todos los productos" is pressed, then the whole shop opens', async () => {
    stubCatalogApi({ listings: [listed([])] });
    const { router } = renderRoute('/adultos');

    expect(await screen.findByText(es.catalog.noneInLink('Adultos'))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: es.catalog.seeAllProducts }));

    expect(router.state.location.pathname).toBe('/');
  });
});
