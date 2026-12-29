import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { es } from '../../i18n/es.ts';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import { filterOptions, listed, product, queriesTo, stubCatalogApi } from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';
import catalogCss from './catalog.css?raw';

const PRODUCTS = '/api/catalog/products';

async function openFilters(button: string = es.filters.size) {
  await userEvent.click(await screen.findByRole('button', { name: new RegExp(`^${button}`) }));
  const panel = screen.getByRole('dialog', { name: es.filters.title });
  // Its inside loads apart from the page (T-E7-128).
  await within(panel).findByRole('button', { name: es.filters.close });
  return panel;
}

/** Writes a price over the one its field shows. */
async function typePrice(panel: HTMLElement, name: string, pesos: string) {
  const field = within(panel).getByRole('textbox', { name });
  await userEvent.clear(field);
  await userEvent.type(field, pesos);
}

/** A group of the panel, opened first when it starts collapsed. */
async function group(panel: HTMLElement, legend: string) {
  const fieldset = within(panel).getByRole('group', { name: legend });
  const toggle = within(fieldset).getByRole('button', { name: legend });
  if (toggle.getAttribute('aria-expanded') === 'false') {
    await userEvent.click(toggle);
  }
  return fieldset;
}

// Opening the panel and ticking filters takes under 2 s alone, but over 5 s in a busy parallel run.
function onPhone() {
  vi.stubGlobal(
    'matchMedia',
    (query: string) =>
      ({
        matches: query === '(max-width: 859px)',
        media: query,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }) as unknown as MediaQueryList,
  );
}

describe('catalog filters and sort (UC-02)', { timeout: 30_000 }, () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given the filters size M and season summer, when applied, then the grid and the URL show them', async () => {
    const get = stubCatalogApi({ listings: [listed([product('rosa'), product('celeste')]), listed([product('rosa')])] });
    const { router } = renderRoute('/');
    await screen.findByRole('link', { name: /Pijama celeste/i });

    const panel = await openFilters();
    await userEvent.click(within(await group(panel, es.filters.size)).getByRole('checkbox', { name: 'M' }));
    await userEvent.click(within(await group(panel, es.filters.season)).getByRole('checkbox', { name: 'Verano' }));
    await userEvent.click(within(panel).getByRole('button', { name: es.filters.apply }));

    await waitFor(() => {
      expect(screen.queryByRole('link', { name: /Pijama celeste/i })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: /Pijama rosa/i })).toBeInTheDocument();
    expect(queriesTo(get, PRODUCTS)).toEqual([{ page: 0 }, { size: ['M'], season: ['SUMMER'], page: 0 }]);
    expect(router.state.location.search).toBe('?talle=M&temporada=verano');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: es.filters.groupWithCount(es.filters.size, 1) })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: es.filters.groupWithCount(es.filters.season, 1) })).toBeInTheDocument();
  });

  it('given an applied filter, when the URL is shared, then whoever opens it sees the same filters', async () => {
    const get = stubCatalogApi({ listings: [listed([product('rosa')])] });

    renderRoute('/categoria/pijamas?talle=M&color=Rosa&temporada=verano&precio-hasta=20000&orden=menor-precio');

    await screen.findByRole('link', { name: /Pijama rosa/i });
    expect(queriesTo(get, PRODUCTS)).toEqual([
      { category: 'pijamas', size: ['M'], color: ['Rosa'], season: ['SUMMER'], maxPrice: 2_000_000, sort: 'PRICE_ASC', page: 0 },
    ]);
    expect(screen.getByRole('combobox', { name: es.sort.label })).toHaveValue('PRICE_ASC');
    const panel = await openFilters();
    expect(within(await group(panel, es.filters.size)).getByRole('checkbox', { name: 'M' })).toBeChecked();
    expect(within(await group(panel, es.filters.size)).getByRole('checkbox', { name: 'S' })).not.toBeChecked();
    expect(within(await group(panel, es.filters.color)).getByRole('checkbox', { name: 'Rosa' })).toBeChecked();
    expect(within(await group(panel, es.filters.season)).getByRole('checkbox', { name: 'Verano' })).toBeChecked();
    expect(within(panel).getByRole('textbox', { name: es.filters.maxPrice })).toHaveValue(formatMoney(2_000_000));
  });

  it('given filters with no matches, when applied, then a message and a "clear filters" option are shown', async () => {
    const get = stubCatalogApi({ listings: [listed([]), listed([product('rosa')])] });
    const { router } = renderRoute('/?talle=XL&orden=mayor-precio');

    expect(await screen.findByText(es.catalog.noMatches)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: es.catalog.clearFilters }));

    expect(await screen.findByRole('link', { name: /Pijama rosa/i })).toBeInTheDocument();
    expect(router.state.location.search).toBe('?orden=mayor-precio');
    expect(queriesTo(get, PRODUCTS)).toEqual([
      { size: ['XL'], sort: 'PRICE_DESC', page: 0 },
      { sort: 'PRICE_DESC', page: 0 },
    ]);
  });

  it('given filters with no matches, when the listing shows, then there is nothing to order or lay out, and the chibi and a support line come with the message (T-E7-76)', async () => {
    stubCatalogApi({ listings: [listed([])] });
    const { container } = renderRoute('/?talle=XL&color=Rosa');

    expect(await screen.findByText(es.catalog.noMatches)).toBeInTheDocument();
    expect(screen.getByText(es.catalog.noMatchesHint)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: es.catalog.clearFilters })).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: es.sort.label })).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: es.catalog.view })).not.toBeInTheDocument();
    // A combination the visitor made: the heading stays the whole shop's.
    expect(screen.getByRole('heading', { level: 2, name: es.catalog.allTitle })).toBeInTheDocument();
    expect(container.querySelector('.empty-state .empty-state-chibi')).not.toBeNull();
  });

  it('given the "Adultos" filter and no products for adults, when the listing shows, then the heading and the message name it, and "Ver todos los productos" clears it (T-E7-76)', async () => {
    stubCatalogApi({ listings: [listed([]), listed([product('rosa')])] });
    const { router } = renderRoute('/?publico=adultos');

    expect(await screen.findByText(es.catalog.noneInLink('Adultos'))).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Adultos' })).toBeInTheDocument();
    expect(screen.getByText(es.catalog.noneInLinkHint)).toBeInTheDocument();
    expect(screen.queryByText(es.catalog.noMatches)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: es.catalog.seeAllProducts }));

    expect(await screen.findByRole('link', { name: /Pijama rosa/i })).toBeInTheDocument();
    expect(router.state.location.search).toBe('');
    expect(screen.getByRole('heading', { level: 2, name: es.catalog.allTitle })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: es.sort.label })).toBeInTheDocument();
  });

  it('given "Adultos" and a size chosen together, when the listing shows, then the heading reads "Todos los productos" (T-E7-76)', async () => {
    stubCatalogApi({ listings: [listed([product('rosa')])] });
    renderRoute('/?publico=adultos&talle=M');

    await screen.findByRole('link', { name: /Pijama rosa/i });
    expect(screen.getByRole('heading', { level: 2, name: es.catalog.allTitle })).toBeInTheDocument();
  });

  it('given the toolbar\'s styles, when read, then its one line is below the whole block, the chips are smaller than the filter buttons on rose, and the empty state\'s button is a pill (T-E7-76)', () => {
    expect(catalogCss).toMatch(/\.listing-toolbar \{[^}]*border-bottom: 1px solid var\(--line\);/);
    expect(catalogCss).not.toMatch(/\.filters-row \{[^}]*border-bottom/);
    const chip = /\.active-chip \{([^}]*)\}/.exec(catalogCss)?.[1] ?? '';
    expect(chip).toContain('min-height: 32px;');
    expect(chip).toContain('font-size: var(--text-xs);');
    // T-E7-116: 44 px, a comfortable touch target. T-E7-108: the sort has the filter buttons' height, type and edge; only iOS keeps the 16 px of T-E7-91, so it does not zoom in.
    expect(catalogCss).toMatch(/\.sort select \{[^}]*min-height: 44px;[^}]*border: 1px solid var\(--plaque-edge\);[^}]*border-radius: 999px;[^}]*font-size: var\(--text-sm\);/);
    expect(catalogCss).toMatch(/@supports \(-webkit-touch-callout: none\) \{\s*\.sort select \{\s*font-size: var\(--text-base\);/);
    expect(chip).toContain('background: var(--rose-soft);');
    expect(/\.filter-btn \{[^}]*min-height: 44px;[^}]*border: 1px solid var\(--plaque-edge\);[^}]*border-radius: 999px;/.test(catalogCss)).toBe(true);
    expect(catalogCss).toMatch(/\.empty-state \.btn \{\s*border-radius: var\(--radius-pill\);/);
    // From 860 px the sort and the view share the buttons' row.
    expect(catalogCss).toMatch(/@media \(min-width: 860px\) \{\s*\.listing-toolbar \{[\s\S]*?\.listing-toolbar > \.sort \{\s*grid-area: 1 \/ 3;/);
  });

  it('given a category without products and no filters, when it opens, then the empty-category message is kept', async () => {
    stubCatalogApi({ listings: [listed([])] });

    renderRoute('/categoria/vacia?orden=menor-precio');

    expect(await screen.findByText(es.catalog.emptyCategory)).toBeInTheDocument();
    expect(screen.queryByText(es.catalog.noMatches)).not.toBeInTheDocument();
  });

  it('given the listing, when the sort changes, then it applies at once from the first page', async () => {
    const get = stubCatalogApi({ listings: [listed([product('rosa')])] });
    const { router } = renderRoute('/?talle=M');
    await screen.findByRole('link', { name: /Pijama rosa/i });

    await userEvent.selectOptions(screen.getByRole('combobox', { name: es.sort.label }), es.sort.PRICE_DESC);

    await waitFor(() => {
      expect(queriesTo(get, PRODUCTS)).toEqual([
        { size: ['M'], page: 0 },
        { size: ['M'], sort: 'PRICE_DESC', page: 0 },
      ]);
    });
    expect(router.state.location.search).toBe('?talle=M&orden=mayor-precio');
  });

  it('given a price range, when applied, then the API receives cents and the URL keeps whole pesos', async () => {
    const get = stubCatalogApi({ listings: [listed([product('rosa')])] });
    const { router } = renderRoute('/');

    const panel = await openFilters(es.filters.price);
    // The catalog's limits, out to the nearest 500.
    expect(within(panel).getByRole('textbox', { name: es.filters.minPrice })).toHaveValue(formatMoney(1_200_000));
    expect(within(panel).getByRole('textbox', { name: es.filters.maxPrice })).toHaveValue(formatMoney(3_500_000));
    await typePrice(panel, es.filters.minPrice, '15000');
    await typePrice(panel, es.filters.maxPrice, '30000');
    await userEvent.click(within(panel).getByRole('button', { name: es.filters.apply }));

    await waitFor(() => {
      expect(queriesTo(get, PRODUCTS)).toContainEqual({ minPrice: 1_500_000, maxPrice: 3_000_000, page: 0 });
    });
    expect(router.state.location.search).toBe('?precio-desde=15000&precio-hasta=30000');
    expect(screen.getByRole('button', { name: es.filters.groupWithCount(es.filters.price, 1) })).toBeInTheDocument();
  });

  it('given a minimum above the maximum, when applied, then the panel refuses it and nothing is requested', async () => {
    const get = stubCatalogApi({ listings: [listed([product('rosa')])] });
    const { router } = renderRoute('/');
    await screen.findByRole('link', { name: /Pijama rosa/i });

    const panel = await openFilters(es.filters.price);
    await typePrice(panel, es.filters.minPrice, '30000');
    await typePrice(panel, es.filters.maxPrice, '10000');
    await userEvent.click(within(panel).getByRole('button', { name: es.filters.apply }));

    expect(within(panel).getByRole('alert')).toHaveTextContent(es.filters.priceRangeError);
    expect(within(panel).getByRole('textbox', { name: es.filters.minPrice })).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(queriesTo(get, PRODUCTS)).toHaveLength(1);
    expect(router.state.location.search).toBe('');
  });

  it('given choices in the panel, when it is closed without applying, then they are discarded', async () => {
    const get = stubCatalogApi({ listings: [listed([product('rosa')])] });
    renderRoute('/');

    let panel = await openFilters();
    await userEvent.click(within(await group(panel, es.filters.size)).getByRole('checkbox', { name: 'L' }));
    await userEvent.click(within(panel).getByRole('button', { name: es.filters.close }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    panel = await openFilters();
    expect(within(await group(panel, es.filters.size)).getByRole('checkbox', { name: 'L' })).not.toBeChecked();
    expect(queriesTo(get, PRODUCTS)).toHaveLength(1);
  });

  it('given applied filters, when "Clear" and then "Show results" are pressed, then every filter goes', async () => {
    const get = stubCatalogApi({ listings: [listed([product('rosa')])] });
    const { router } = renderRoute('/?talle=M&publico=adultos&precio-desde=1000&orden=menor-precio');

    const panel = await openFilters();
    await userEvent.click(within(panel).getByRole('button', { name: es.filters.clear }));

    expect(within(panel).getAllByRole('checkbox').filter((box) => (box as HTMLInputElement).checked)).toHaveLength(0);
    expect(within(panel).getByRole('textbox', { name: es.filters.minPrice })).toHaveValue(formatMoney(1_200_000));
    await userEvent.click(within(panel).getByRole('button', { name: es.filters.apply }));

    await waitFor(() => {
      expect(router.state.location.search).toBe('?orden=menor-precio');
    });
    expect(queriesTo(get, PRODUCTS).at(-1)).toEqual({ sort: 'PRICE_ASC', page: 0 });
  });

  it('given imported products without a material, when the panel opens, then there is no material group (T-E7-115)', async () => {
    stubCatalogApi({
      listings: [listed([product('rosa')])],
      filters: filterOptions({ materials: [esAdmin.productImport.defaultMaterial] }),
    });
    renderRoute('/');

    const panel = await openFilters();

    await group(panel, es.filters.color);
    expect(within(panel).queryByRole('group', { name: es.filters.material })).not.toBeInTheDocument();
  });

  it('given products without colors, when the panel opens, then "Único" is not offered as a color (T-E1-34)', async () => {
    stubCatalogApi({ listings: [listed([product('rosa')])], filters: filterOptions({ colors: ['Rosa', 'Único'] }) });
    renderRoute('/');

    const colors = await group(await openFilters(), es.filters.color);

    expect(within(colors).getAllByRole('checkbox')).toHaveLength(1);
    expect(within(colors).getByRole('checkbox', { name: 'Rosa' })).toBeInTheDocument();
  });

  it('given the filter options, when the panel opens, then it offers them in order and leaves out empty groups', async () => {
    stubCatalogApi({
      listings: [listed([product('rosa')])],
      filters: filterOptions({ materials: [], minPriceCents: null, maxPriceCents: null }),
    });
    renderRoute('/');

    const panel = await openFilters();

    const labels = async (legend: string) =>
      within(await group(panel, legend))
        .getAllByRole('checkbox')
        .map((box) => box.closest('label')?.textContent);
    expect(await labels(es.filters.size)).toEqual(['S', 'M', 'L']);
    expect(await labels(es.filters.color)).toEqual(['Rosa', 'Celeste']);
    expect(await labels(es.filters.season)).toEqual(['Verano', 'Invierno']);
    expect(await labels(es.filters.audience)).toEqual(['Adultos', 'Niños']);
    expect(within(panel).queryByRole('group', { name: es.filters.material })).not.toBeInTheDocument();
    expect(within(panel).queryByRole('group', { name: es.filters.price })).not.toBeInTheDocument();
    const legends = within(panel)
      .getAllByRole('group')
      .map((fieldset) => fieldset.querySelector('legend button span')?.textContent);
    expect(legends).toEqual([es.filters.audience, es.filters.size, es.filters.color, es.filters.season, es.sort.label]);
  });

  it('given a shared value no longer offered, when the panel opens, then it is still shown checked to remove it', async () => {
    stubCatalogApi({ listings: [listed([])] });
    renderRoute('/?talle=XXL');

    const panel = await openFilters();

    expect(within(await group(panel, es.filters.size)).getByRole('checkbox', { name: 'XXL' })).toBeChecked();
  });
});

describe('organized filters panel (changes to UC-02)', { timeout: 30_000 }, () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const toggleOf = (panel: HTMLElement, legend: string) =>
    within(within(panel).getByRole('group', { name: legend })).getByRole('button', { name: legend });

  it('given a button of the bar, when pressed, then its group and the groups with values open, the rest collapse', async () => {
    stubCatalogApi({ listings: [listed([product('rosa')])] });
    renderRoute('/?temporada=verano');

    const panel = await openFilters(es.filters.color);

    expect(toggleOf(panel, es.filters.color)).toHaveAttribute('aria-expanded', 'true');
    expect(toggleOf(panel, es.filters.season)).toHaveAttribute('aria-expanded', 'true');
    expect(toggleOf(panel, es.filters.size)).toHaveAttribute('aria-expanded', 'false');
    expect(toggleOf(panel, es.filters.material)).toHaveAttribute('aria-expanded', 'false');
    expect(within(panel).queryByRole('checkbox', { name: 'M' })).not.toBeInTheDocument();
  });

  it('given values chosen in a group, when it is collapsed, then its header still says them', async () => {
    stubCatalogApi({ listings: [listed([product('rosa')])] });
    renderRoute('/');

    const panel = await openFilters();
    await userEvent.click(within(await group(panel, es.filters.size)).getByRole('checkbox', { name: 'M' }));
    await userEvent.click(within(await group(panel, es.filters.size)).getByRole('checkbox', { name: 'L' }));
    await userEvent.click(toggleOf(panel, es.filters.size));

    expect(toggleOf(panel, es.filters.size)).toHaveAttribute('aria-expanded', 'false');
    expect(toggleOf(panel, es.filters.size)).toHaveAccessibleDescription('M, L');
  });

  it('given letter, number and one-size sizes, when the panel opens, then they come apart, each in natural order', async () => {
    stubCatalogApi({
      listings: [listed([product('rosa')])],
      filters: filterOptions({ sizes: ['10', '2', 'Único', 'XL', 'S', '4'] }),
    });
    renderRoute('/');

    const panel = await openFilters();
    const sizes = await group(panel, es.filters.size);

    const kinds = [...sizes.querySelectorAll('.size-kind')].map((kind) => ({
      name: kind.querySelector('.size-kind-name')?.textContent,
      sizes: within(kind as HTMLElement)
        .getAllByRole('checkbox')
        .map((box) => box.closest('label')?.textContent),
    }));
    expect(kinds).toEqual([
      { name: es.filters.sizeKinds.letters, sizes: ['S', 'XL'] },
      { name: es.filters.sizeKinds.numbers, sizes: ['2', '4', '10'] },
      { name: es.filters.sizeKinds.other, sizes: ['Único'] },
    ]);
  });

  it('given applied filters, when one chip is removed, then only that value goes and the sort stays', async () => {
    const get = stubCatalogApi({ listings: [listed([product('rosa')])] });
    const { router } = renderRoute('/?talle=M&publico=adultos&precio-hasta=20000&orden=menor-precio');

    const applied = await screen.findByRole('group', { name: es.filters.applied });
    expect(within(applied).getAllByRole('button').map((chip) => chip.textContent)).toEqual([
      es.audiences.ADULTS,
      es.filters.sizeChip('M'),
      es.filters.priceUpTo(formatMoney(2_000_000)),
      es.filters.clearAll,
    ]);
    await userEvent.click(within(applied).getByRole('button', { name: es.filters.removeChip(es.filters.sizeChip('M')) }));

    await waitFor(() => {
      expect(router.state.location.search).toBe('?publico=adultos&precio-hasta=20000&orden=menor-precio');
    });
    expect(queriesTo(get, PRODUCTS).at(-1)).toEqual({ audience: ['WOMEN', 'MEN', 'UNISEX'], maxPrice: 2_000_000, sort: 'PRICE_ASC', page: 0 });
  });

  it('given a chip removed, when the chips change, then the focus goes to the next chip, then to the filter bar', async () => {
    stubCatalogApi({ listings: [listed([product('rosa')])] });
    renderRoute('/?talle=M&talle=L');

    const applied = await screen.findByRole('group', { name: es.filters.applied });
    await userEvent.click(within(applied).getByRole('button', { name: es.filters.removeChip(es.filters.sizeChip('M')) }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: es.filters.removeChip(es.filters.sizeChip('L')) })).toHaveFocus();
    });
    await userEvent.keyboard('{Enter}');

    await waitFor(() => {
      expect(screen.queryByRole('group', { name: es.filters.applied })).not.toBeInTheDocument();
    });
    expect(within(screen.getByRole('group', { name: es.filters.bar })).getAllByRole('button')[0]).toHaveFocus();
  });

  it('given applied filters, when "Clear all" is pressed, then every filter goes and the sort stays', async () => {
    stubCatalogApi({ listings: [listed([product('rosa')])] });
    const { router } = renderRoute('/?talle=M&color=Rosa&orden=menor-precio');

    const applied = await screen.findByRole('group', { name: es.filters.applied });
    await userEvent.click(within(applied).getByRole('button', { name: es.filters.clearAll }));

    await waitFor(() => {
      expect(router.state.location.search).toBe('?orden=menor-precio');
    });
    expect(screen.queryByRole('group', { name: es.filters.applied })).not.toBeInTheDocument();
  });
});

describe('filter bar (T-E7-06, changes to UC-02)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const bar = () => within(screen.getByRole('group', { name: es.filters.bar }));

  it('given the "Talle" button, when pressed, then the filter panel opens with the focus on the size group', async () => {
    stubCatalogApi({ listings: [listed([product('rosa')])] });
    renderRoute('/');

    const panel = await openFilters(es.filters.size);

    // Open already: the pressed button's group is never collapsed.
    await waitFor(() => {
      expect(
        within(within(panel).getByRole('group', { name: es.filters.size })).getByRole('checkbox', { name: 'S' }),
      ).toHaveFocus();
    });
  });

  it('given the "Precio" button, when pressed, then the focus goes to the minimum price', async () => {
    stubCatalogApi({ listings: [listed([product('rosa')])] });
    renderRoute('/');

    const panel = await openFilters(es.filters.price);

    await waitFor(() => {
      expect(within(panel).getByRole('slider', { name: es.filters.minPriceSlider })).toHaveFocus();
    });
  });

  it('given the filter options, when the bar shows, then it has a button per group in order, without empty groups', async () => {
    stubCatalogApi({
      listings: [listed([product('rosa')])],
      filters: filterOptions({ materials: [], minPriceCents: null, maxPriceCents: null }),
    });
    renderRoute('/');

    await waitFor(() => {
      expect(bar().getAllByRole('button').map((button) => button.textContent)).toEqual([
        es.filters.audience,
        es.filters.size,
        es.filters.color,
        es.filters.season,
      ]);
    });
  });

  it('given values chosen in two groups, when the bar shows, then each of those buttons says how many', async () => {
    stubCatalogApi({ listings: [listed([product('rosa')])] });
    renderRoute('/?talle=S&talle=M&publico=adultos');

    await waitFor(() => {
      expect(bar().getByRole('button', { name: 'Talle (2)' })).toBeInTheDocument();
    });
    expect(bar().getByRole('button', { name: 'Público (1)' })).toBeInTheDocument();
    expect(bar().getByRole('button', { name: es.filters.color })).toBeInTheDocument();
  });

  it('given a shared value in a group without options, when the bar shows, then its button stays to remove it', async () => {
    stubCatalogApi({ listings: [listed([])], filters: filterOptions({ materials: [] }) });
    renderRoute('/?material=Polar');

    expect(await screen.findByRole('button', { name: 'Material (1)' })).toBeInTheDocument();
  });
});

describe('the listing toolbar on a phone (T-E7-108)', { timeout: 30_000 }, () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('given a header link\'s filter that names the listing, when it opens, then no chip repeats it', async () => {
    stubCatalogApi({ listings: [listed([product('rosa')])] });
    renderRoute('/?temporada=verano');
    await screen.findByRole('link', { name: /Pijama rosa/i });
    expect(screen.queryByRole('group', { name: es.filters.applied })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: es.header.season })).toBeInTheDocument();
  });

  it('given the season filter and a size, when the listing opens, then the heading no longer names the season and both chips show', async () => {
    stubCatalogApi({ listings: [listed([product('rosa')])] });
    renderRoute('/?temporada=verano&talle=M');

    const applied = await screen.findByRole('group', { name: es.filters.applied });
    expect(within(applied).getAllByRole('button', { name: /^Quitar/ })).toHaveLength(2);
    expect(within(applied).getByRole('button', { name: es.filters.clearAll })).toBeInTheDocument();
  });

  it('given a category with the season filter, when it opens, then the chip shows: the heading is the category, not the season', async () => {
    stubCatalogApi({ listings: [listed([product('rosa')])] });
    renderRoute('/categoria/pijamas?temporada=verano');

    const applied = await screen.findByRole('group', { name: es.filters.applied });
    expect(within(applied).getAllByRole('button')).toHaveLength(1);
  });

  it('given a phone, when the listing shows, then "Filtros (N)" opens the whole panel, and only what is applied shows as chips (T-E7-141)', async () => {
    onPhone();
    stubCatalogApi({ listings: [listed([product('rosa')])] });
    renderRoute('/?talle=M&stock=si');

    const button = await screen.findByRole('button', { name: es.filters.open(2) });
    expect(screen.queryByRole('group', { name: es.filters.bar })).not.toBeInTheDocument();
    const bar = button.closest('.listing-bar') as HTMLElement;
    expect(within(bar).getByRole('combobox', { name: es.sort.label })).toBeInTheDocument();
    const chips = screen.getByRole('group', { name: es.filters.applied });
    expect(within(chips).getAllByRole('listitem')).toHaveLength(2);
    expect(bar).not.toContainElement(chips);

    await userEvent.click(button);

    expect(await screen.findByRole('dialog', { name: es.filters.title })).toBeInTheDocument();
  });

  it('given a phone, when the listing shows, then one round button names the view it switches to and switches both ways', async () => {
    onPhone();
    stubCatalogApi({ listings: [listed([product('rosa')])] });
    renderRoute('/');

    await userEvent.click(await screen.findByRole('button', { name: es.catalog.listView }));

    expect(await screen.findByRole('button', { name: es.catalog.gridView })).toHaveClass('view-switch');
    expect(screen.queryByRole('button', { name: es.catalog.listView })).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: es.catalog.view })).not.toBeInTheDocument();
  });
});
