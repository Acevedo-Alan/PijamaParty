import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { es } from '../../i18n/es.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import { filterCounts, filterOptions, listed, product, queriesTo, stubCatalogApi } from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';

const PRODUCTS = '/api/catalog/products';
const COUNTS = '/api/catalog/filters/counts';
const f = es.filters;

async function open(button: string) {
  await userEvent.click(await screen.findByRole('button', { name: new RegExp(`^${button}`) }));
  const panel = screen.getByRole('dialog', { name: f.title });
  await within(panel).findByRole('button', { name: f.close });
  return panel;
}

function stub() {
  return stubCatalogApi({ listings: [listed([product('rosa')])], counts: filterCounts() });
}

const slider = (panel: HTMLElement, name: string) => within(panel).getByRole<HTMLInputElement>('slider', { name });
const field = (panel: HTMLElement, name: string) => within(panel).getByRole('textbox', { name });
const pesos = (amount: number) => formatMoney(amount * 100);

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the price slider (T-E7-128)', { timeout: 30_000 }, () => {
  it('given the catalog\'s prices, when the group opens, then the handles are at its limits and say so aloud', async () => {
    stub();
    renderRoute('/');
    const panel = await open(f.price);

    const min = slider(panel, f.minPriceSlider);
    expect(min).toHaveAttribute('min', '12000');
    expect(min).toHaveAttribute('max', '35000');
    expect(min).toHaveAttribute('step', '500');
    expect(min).toHaveValue('12000');
    expect(min).toHaveAttribute('aria-valuetext', '12 mil pesos');
    expect(slider(panel, f.maxPriceSlider)).toHaveValue('35000');
  });

  it('given a handle with the keyboard, when arrows, Page Up and Down, Home and End are pressed, then it moves by 500, by 5.000 and to the ends, and its field says the same', async () => {
    stub();
    renderRoute('/');
    const panel = await open(f.price);
    const min = slider(panel, f.minPriceSlider);
    min.focus();

    await userEvent.keyboard('{ArrowRight}');
    expect(min).toHaveValue('12500');
    expect(min).toHaveAttribute('aria-valuetext', '12 mil 500 pesos');
    expect(field(panel, f.minPrice)).toHaveValue(pesos(12_500));
    await userEvent.keyboard('{PageUp}');
    expect(min).toHaveValue('17500');
    await userEvent.keyboard('{PageDown}{ArrowLeft}{ArrowLeft}');
    expect(min).toHaveValue('12000');
    await userEvent.keyboard('{End}');
    expect(min).toHaveValue('34500');
    await userEvent.keyboard('{Home}');
    expect(min).toHaveValue('12000');
  });

  it('given two handles, when one is taken past the other, then it stops one step before', async () => {
    stub();
    renderRoute('/?precio-desde=15000&precio-hasta=20000');
    const panel = await open(f.price);
    const min = slider(panel, f.minPriceSlider);
    const max = slider(panel, f.maxPriceSlider);

    fireEvent.change(min, { target: { value: '30000' } });
    expect(min).toHaveValue('19500');
    fireEvent.change(max, { target: { value: '13000' } });
    expect(max).toHaveValue('20000');
    expect(field(panel, f.minPrice)).toHaveValue(pesos(19_500));
    expect(field(panel, f.maxPrice)).toHaveValue(pesos(20_000));
  });

  it('given the two handles together, when the one on top is dragged the other way, then the covered one moves', async () => {
    stub();
    renderRoute('/?precio-desde=15000&precio-hasta=15500');
    const panel = await open(f.price);
    const max = slider(panel, f.maxPriceSlider);

    fireEvent.pointerDown(max);
    fireEvent.change(max, { target: { value: '13000' } });

    expect(slider(panel, f.minPriceSlider)).toHaveValue('13000');
    expect(max).toHaveValue('15500');
  });

  it('given a price typed in a field, when it is left, then the handle goes to the nearest step and a range backwards says why it cannot be', async () => {
    stub();
    renderRoute('/');
    const panel = await open(f.price);
    const min = field(panel, f.minPrice);

    await userEvent.clear(min);
    await userEvent.type(min, '18240');
    expect(slider(panel, f.minPriceSlider)).toHaveValue('18000');
    const max = field(panel, f.maxPrice);
    await userEvent.clear(max);
    await userEvent.type(max, '9000');
    expect(within(panel).queryByRole('alert')).not.toBeInTheDocument();
    await userEvent.tab();

    expect(within(panel).getByRole('alert')).toHaveTextContent(f.priceRangeError);
    expect(min).toHaveValue(pesos(18_240));
    expect(max).toHaveAttribute('aria-invalid', 'true');
  });

  it('given a handle back at the catalog\'s limit, when applied, then it does not filter', async () => {
    stub();
    const { router } = renderRoute('/?precio-desde=15000&precio-hasta=20000');
    const panel = await open(f.price);

    slider(panel, f.minPriceSlider).focus();
    await userEvent.keyboard('{Home}');
    await userEvent.click(within(panel).getByRole('button', { name: /^Ver \d/ }));

    await waitFor(() => {
      expect(router.state.location.search).toBe('?precio-hasta=20000');
    });
  });
});

describe('the counts of the filters panel (T-E7-128)', { timeout: 30_000 }, () => {
  it('given the counts, when the panel opens, then each option says how many and one without products cannot be chosen', async () => {
    stub();
    renderRoute('/');
    const panel = await open(f.size);

    expect(await within(panel).findByRole('button', { name: f.applyCount(9) })).toBeInTheDocument();
    const medium = within(panel).getByRole('checkbox', { name: 'M' });
    expect(medium).toHaveAccessibleDescription(es.catalog.productCount(6));
    expect(medium.closest('label')).toHaveTextContent('M(6)');
    const large = within(panel).getByRole('checkbox', { name: 'L' });
    expect(large).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(large);
    expect(large).not.toBeChecked();
    expect(within(panel).getByRole('status')).toHaveTextContent(f.resultCount(9));
  });

  it('given a chosen option left without products, when the panel shows it, then it can still be taken off', async () => {
    stub();
    renderRoute('/?talle=L');
    const panel = await open(f.size);
    await within(panel).findByRole('button', { name: f.applyCount(9) });

    const large = within(panel).getByRole('checkbox', { name: 'L' });
    expect(large).not.toHaveAttribute('aria-disabled');
    await userEvent.click(large);
    expect(large).not.toBeChecked();
  });

  it('given the slider moving, when the range changes, then the button counts at once and the server is asked only when it settles', async () => {
    const get = stub();
    renderRoute('/');
    const panel = await open(f.price);
    await within(panel).findByRole('button', { name: f.applyCount(9) });

    slider(panel, f.minPriceSlider).focus();
    await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}');

    expect(within(panel).getByRole('button', { name: f.applyCount(5) })).toBeInTheDocument();
    expect(queriesTo(get, COUNTS)).toHaveLength(1);
    await waitFor(() => {
      expect(queriesTo(get, COUNTS)).toEqual([{}, { minPrice: 1_350_000 }]);
    });
    expect(queriesTo(get, PRODUCTS)).toHaveLength(1);
  });

  it('given counts that cannot be loaded, when the panel opens, then it works without them', async () => {
    stubCatalogApi({ listings: [listed([product('rosa')])] });
    renderRoute('/');
    const panel = await open(f.size);

    expect(within(panel).getByRole('button', { name: f.apply })).toBeInTheDocument();
    expect(within(panel).getByRole('checkbox', { name: 'L' })).not.toHaveAttribute('aria-disabled');
  });
});

describe('the choices of the filters panel (T-E7-128)', { timeout: 30_000 }, () => {
  it('given choices, when their chips are removed or all cleared in the panel, then the options follow and nothing applies yet', async () => {
    const get = stub();
    const { router } = renderRoute('/?talle=M&publico=adultos&color=Rosa');
    const panel = await open(f.size);
    const chips = within(panel).getByRole('group', { name: f.chosenInPanel });

    await userEvent.click(within(chips).getByRole('button', { name: f.removeChip(f.sizeChip('M')) }));
    expect(within(panel).getByRole('checkbox', { name: 'M' })).not.toBeChecked();
    expect(within(panel).getByRole('checkbox', { name: 'Adultos' })).toBeChecked();
    await userEvent.click(within(chips).getByRole('button', { name: f.clearAll }));

    expect(within(panel).queryByRole('group', { name: f.chosenInPanel })).not.toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: f.close })).toHaveFocus();
    expect(router.state.location.search).toBe('?talle=M&publico=adultos&color=Rosa');
    expect(queriesTo(get, PRODUCTS)).toHaveLength(1);
  });

  it('given "Solo con stock" and an order chosen in the panel, when applied, then both reach the listing, the URL and a chip', async () => {
    const get = stub();
    const { router } = renderRoute('/');
    const panel = await open(f.size);

    await userEvent.click(within(panel).getByRole('switch', { name: new RegExp(f.inStockOnly) }));
    await userEvent.click(within(panel).getByRole('button', { name: es.sort.label }));
    await userEvent.click(within(panel).getByRole('radio', { name: es.sort.PRICE_ASC }));
    await userEvent.click(within(panel).getByRole('button', { name: /^Ver/ }));

    await waitFor(() => {
      expect(queriesTo(get, PRODUCTS).at(-1)).toEqual({ inStock: true, sort: 'PRICE_ASC', page: 0 });
    });
    expect(router.state.location.search).toBe('?stock=si&orden=menor-precio');
    expect(screen.getByRole('button', { name: f.removeChip(f.inStockChip) })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: es.sort.label })).toHaveTextContent(es.sort.PRICE_ASC);
  });

  it('given colors the store knows, when the group opens, then each has its circle beside its name; a design has only its name', async () => {
    stubCatalogApi({
      listings: [listed([product('rosa')])],
      filters: filterOptions({ colors: ['Rosa', 'Snoopy en su casita'] }),
    });
    renderRoute('/');
    const panel = await open(f.color);

    expect(within(panel).getAllByTestId('filter-swatch')).toHaveLength(1);
    expect(within(panel).getByRole('checkbox', { name: 'Rosa' }).closest('label')).toContainElement(
      within(panel).getByTestId('filter-swatch'),
    );
    expect(within(panel).getByRole('checkbox', { name: 'Snoopy en su casita' })).toBeInTheDocument();
  });

  it('given the panel, when Escape is pressed, then it closes', async () => {
    stub();
    renderRoute('/');
    const panel = await open(f.size);

    fireEvent(panel, new Event('cancel', { cancelable: true }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});
