import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { category, connectionLost, problem, signedIn, stubApi } from '../../test/adminApi.ts';
import { answer } from '../../test/catalogApi.ts';
import { answerDialog } from '../../test/answerDialog.ts';
import { renderRoute } from '../../test/renderRoute.tsx';

const messages = esAdmin.stockOverview;
const chip = (name: string, count: number) => `${name} ${String(count)}`;
const STOCK = 'GET /api/admin/catalog/stock';
const ADJUST = 'POST /api/admin/stock-adjustments';
const SUMMER = '6f1c2b3a-0000-4000-8000-0000000000c1';
const categories = answer(200, [category(SUMMER, 'Verano')]);
const LUNA_M = 'talle M de Pijama Luna';

function row(size: string, onHand: number, reserved = 0, overrides: Record<string, unknown> = {}) {
  return {
    variantId: `v-${size}`,
    productId: 'p-1',
    productName: 'Pijama Luna',
    size,
    color: 'Rosa',
    sku: `PP-${size}`,
    published: true,
    onHand,
    reserved,
    available: onHand - reserved,
    coverUrl: '/uploads/luna-400.webp',
    ...overrides,
  };
}

function other(size: string, onHand: number, overrides: Record<string, unknown> = {}) {
  return row(size, onHand, 0, {
    variantId: `b-${size}`,
    productId: 'p-2',
    productName: 'Bata',
    color: 'Único',
    published: false,
    coverUrl: null,
    ...overrides,
  });
}

function open(items: unknown[], routes: Record<string, unknown> = {}, address = '/admin/stock') {
  const api = stubApi({
    'GET /api/admin/auth/me': signedIn,
    'GET /api/admin/catalog/categories': categories,
    'GET /api/admin/store/settings': answer(200, { version: 1, lowStockThreshold: 3 }),
    [STOCK]: answer(200, { items, hasMore: false }),
    ...routes,
  });
  return { api, ...renderRoute(address) };
}

const field = (name: string) => screen.findByRole('textbox', { name: `Stock ${name}` });

async function set(name: string, units: string) {
  const input = await field(name);
  await userEvent.clear(input);
  await userEvent.type(input, units);
}

async function save() {
  await userEvent.click(screen.getByRole('button', { name: messages.save }));
}

describe('Stock screen (UC-07, T-E8-09, T-E8-41)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given sizes of two products, when the screen opens, then each product is a row with its cover, units and sizes in order, and only what needs a look is said', async () => {
    const { api } = open([row('M', 0), other('Único', 1), row('S', 4, 3), row('L', 9)]);

    const luna = within((await screen.findByRole('heading', { name: 'Pijama Luna' })).closest('li') as HTMLElement);
    expect(luna.getByText('13 unidades')).toBeInTheDocument();
    expect(luna.queryByText(messages.hidden)).not.toBeInTheDocument();
    const sizes = luna.getAllByRole('listitem');
    expect(sizes.map((size) => size.dataset.level)).toEqual(['LOW', 'OUT', 'OK']);
    expect(await field('talle S de Pijama Luna')).toHaveAccessibleDescription(new RegExp(`${messages.few}.*${messages.held(3, 1)}`));
    expect(await field(LUNA_M)).toHaveAccessibleDescription(messages.levels.OUT);
    expect(await field('talle L de Pijama Luna')).toHaveAccessibleDescription('');
    expect(await field('talle L de Pijama Luna')).toHaveValue('9');
    const cover = document.querySelector('.product-thumb img');
    expect(cover).toHaveAttribute('src', '/uploads/luna-400.webp');
    expect(cover).toHaveAttribute('loading', 'lazy');
    const bata = within(screen.getByRole('heading', { name: 'Bata' }).closest('li') as HTMLElement);
    expect(bata.getByText(messages.hidden)).toBeInTheDocument();
    expect(await field('único de Bata')).toHaveValue('1');
    expect(api.callsTo(STOCK)[0]?.options.params?.query).toEqual({ page: 0, size: 500 });
  });

  it('given a color typed as "Si", when shown, then it is named as a color beside the product and never glued to the size', async () => {
    open([row('S', 1, 0, { color: 'Si' })]);

    expect(await screen.findByText('Color: Si')).toBeInTheDocument();
    expect(await field('talle S de Pijama Luna')).toBeInTheDocument();
    expect(screen.queryByText('S · Si')).not.toBeInTheDocument();
  });

  it('given a product in two colors, when shown, then its sizes are gathered by color and named with it', async () => {
    open([row('S', 1), row('S', 2, 0, { variantId: 'v-azul', color: 'Azul' })]);

    expect(await field('talle S, Azul de Pijama Luna')).toHaveValue('2');
    expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual(['Azul', 'Rosa']);
  });

  it('given a longer stock than one page, when the screen opens, then every page is read', async () => {
    const { api } = open([], { [STOCK]: [answer(200, { items: [row('S', 1)], hasMore: true }), answer(200, { items: [row('M', 2)], hasMore: false })] });

    expect(await field(LUNA_M)).toHaveValue('2');
    expect(api.callsTo(STOCK).map((call) => call.options.params?.query)).toEqual([{ page: 0, size: 500 }, { page: 1, size: 500 }]);
  });

  it('given filters in the address, when the screen opens, then the category is asked for and the rest filter what was read, whole products', async () => {
    const { api } = open([row('M', 0), row('L', 9), other('Único', 0)], {}, `/admin/stock?filtro=OUT&buscar=LUNA&categoria=${SUMMER}`);

    expect(await field('talle L de Pijama Luna')).toBeInTheDocument();
    expect(screen.queryByText('Bata')).not.toBeInTheDocument();
    expect(api.callsTo(STOCK)[0]?.options.params?.query).toEqual({ page: 0, size: 500, category: SUMMER });
    expect(screen.getByLabelText(messages.search)).toHaveValue('LUNA');
    expect(screen.getByRole('button', { name: chip(messages.levels.OUT, 1) })).toHaveAttribute('aria-pressed', 'true');
  });

  it('given a whole SKU typed, when it is a size of a product, then only that product shows; nothing else is asked for', async () => {
    const { api, router } = open([row('M', 0), other('Único', 0)]);
    await field(LUNA_M);

    await userEvent.type(screen.getByLabelText(messages.search), 'pp-m');

    expect(screen.queryByText('Bata')).not.toBeInTheDocument();
    expect(await field(LUNA_M)).toBeInTheDocument();
    expect(new URLSearchParams(router.state.location.search).get('buscar')).toBe('pp-m');
    expect(api.callsTo(STOCK)).toHaveLength(1);

    await userEvent.type(screen.getByLabelText(messages.search), 'zzz');
    expect(screen.getByText(messages.emptyFiltered)).toBeInTheDocument();
  });

  it('given units set and one more by the button, when saved, then each size sends its difference with the note and shows the new units', async () => {
    const { api } = open([row('S', 1), row('M', 4, 3)], {
      [ADJUST]: [answer(201, { variantId: 'v-S', onHand: 2 }), answer(201, { variantId: 'v-M', onHand: 7 })],
    });

    await userEvent.click(await screen.findByRole('button', { name: messages.oneMore('Stock talle S de Pijama Luna') }));
    await set(LUNA_M, '7');
    expect(screen.getByText(messages.pending(2))).toBeInTheDocument();
    expect(api.callsTo(ADJUST)).toHaveLength(0);
    await userEvent.type(screen.getByLabelText(messages.note), ' Llegó el pedido ');
    await save();

    expect(await screen.findByText(messages.savedCount(2))).toBeInTheDocument();
    expect(api.callsTo(ADJUST).map((call) => call.options.body)).toEqual([
      { variantId: 'v-S', quantity: 1, note: 'Llegó el pedido' },
      { variantId: 'v-M', quantity: 3, note: 'Llegó el pedido' },
    ]);
    const medium = (await field(LUNA_M)).closest('li');
    expect(screen.getByText('9 unidades')).toBeInTheDocument();
    expect(medium).toHaveAttribute('data-level', 'OK');
    expect(screen.queryByRole('region', { name: messages.pendingLabel })).not.toBeInTheDocument();
    expect(api.callsTo(STOCK)).toHaveLength(1);
  });

  it('given units typed back to what they were, then nothing is pending; "Descartar" forgets the rest', async () => {
    open([row('M', 4)]);

    await set(LUNA_M, '7');
    await set(LUNA_M, '4');
    expect(screen.queryByRole('region', { name: messages.pendingLabel })).not.toBeInTheDocument();
    await set(LUNA_M, '7');
    await userEvent.click(screen.getByRole('button', { name: messages.discard }));

    expect(await field(LUNA_M)).toHaveValue('4');
  });

  it('given less than the reserved units or no number, when saved, then the field says why and nothing is sent', async () => {
    const { api } = open([row('M', 4, 3), row('L', 1)]);

    await set(LUNA_M, '2');
    await set('talle L de Pijama Luna', 'dos');
    await save();

    expect(await field(LUNA_M)).toHaveAccessibleDescription(esAdmin.stock.wouldGoBelowReserved(3, 4));
    expect(await field('talle L de Pijama Luna')).toHaveAccessibleDescription(messages.unitsInvalid);
    expect(await field('talle L de Pijama Luna')).toHaveAttribute('aria-invalid', 'true');
    expect(api.callsTo(ADJUST)).toHaveLength(0);
  });

  it('given one refused and one lost, when saved again, then only they go, the lost one with its key', async () => {
    const { api } = open([row('S', 1), row('M', 4), row('L', 2)], {
      [ADJUST]: [
        answer(201, { variantId: 'v-S', onHand: 5 }),
        connectionLost(),
        problem(409, { problem: 'WOULD_GO_NEGATIVE', onHand: 0 }),
        answer(201, { variantId: 'v-M', onHand: 5 }),
        answer(201, { variantId: 'v-L', onHand: 1 }),
      ],
    });
    await set('talle S de Pijama Luna', '5');
    await set(LUNA_M, '5');
    await set('talle L de Pijama Luna', '1');
    await save();

    expect(await screen.findByText(messages.failedCount(2))).toBeInTheDocument();
    expect(await field(LUNA_M)).toHaveAccessibleDescription(messages.connectionLost);
    expect(await field('talle L de Pijama Luna')).toHaveAccessibleDescription(esAdmin.stock.wouldGoNegative(0));
    await save();

    await screen.findByText(messages.savedCount(2));
    const calls = api.callsTo(ADJUST).map((call) => call.options);
    const key = (index: number) => calls[index]?.params?.header?.['Idempotency-Key'];
    expect(calls).toHaveLength(5);
    expect(key(1)).toMatch(/^[0-9a-f-]{36}$/);
    expect(key(3)).toBe(key(1));
    expect(key(4)).not.toBe(key(2));
  });

  it('given a sale while editing, when saved, then it says the units it ended with', async () => {
    open([row('M', 4)], { [ADJUST]: answer(201, { variantId: 'v-M', onHand: 6 }) });

    await set(LUNA_M, '7');
    await save();

    expect(await screen.findByText(messages.moved('Pijama Luna, Talle M, Rosa', 6))).toBeInTheDocument();
  });

  it('given something typed, when the filter changes, then it stays without asking; leaving the screen asks', async () => {
    const { router } = open([row('M', 0)]);
    await set(LUNA_M, '7');

    await userEvent.click(screen.getByRole('button', { name: chip(messages.levels.LOW, 0) }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByText(messages.pending(1))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: chip(messages.levels.OUT, 1) }));
    expect(await field(LUNA_M)).toHaveValue('7');

    await userEvent.click(screen.getByRole('button', { name: messages.moreOf('Pijama Luna') }));
    await userEvent.click(screen.getByRole('menuitem', { name: messages.viewProduct }));
    expect(await screen.findByRole('alertdialog')).toHaveAccessibleDescription(messages.unsavedChanges);
    await answerDialog(esAdmin.leave.title, esAdmin.leave.cancel);
    expect(router.state.location.pathname).toBe('/admin/stock');
  });

  it('given the filtered screen, when a history opens and its back link is followed, then the filters stay', async () => {
    const { router } = open([row('M', 2)], {
      'GET /api/admin/catalog/products/{id}': answer(404, {}),
      'GET /api/admin/variants/{id}/stock-movements': answer(200, { variantId: 'v-M', onHand: 2, items: [], hasMore: false }),
    }, '/admin/stock?filtro=LOW');

    await userEvent.click(await screen.findByRole('button', { name: messages.moreOf('Pijama Luna') }));
    await userEvent.click(screen.getByRole('menuitem', { name: messages.history }));
    await userEvent.click(await screen.findByRole('link', { name: messages.openHistory }));
    await userEvent.click(await screen.findByRole('link', { name: messages.backToStock }));

    expect(`${router.state.location.pathname}${router.state.location.search}`).toBe('/admin/stock?filtro=LOW');
  });

  it('given a history opened from its address, when shown, then its back link goes to the product', async () => {
    open([], {
      'GET /api/admin/catalog/products/{id}': answer(404, {}),
      'GET /api/admin/variants/{id}/stock-movements': answer(200, { variantId: 'v-M', onHand: 2, items: [], hasMore: false }),
    }, '/admin/productos/p-1/variantes/v-M/stock');

    expect(await screen.findByRole('link', { name: esAdmin.stock.backToProduct })).toHaveAttribute('href', '/admin/productos/p-1');
  });

  it('given more than 25 products, when the next page is asked for, then it shows the rest', async () => {
    const many = Array.from({ length: 27 }, (_, index) =>
      row('M', index, 0, { variantId: `v-${String(index)}`, productId: `p-${String(index)}`, productName: `Pijama ${String(index)}` }));
    open(many);

    expect(await screen.findAllByRole('heading', { level: 2 })).toHaveLength(25);
    await userEvent.click(screen.getByRole('button', { name: esAdmin.productList.next }));

    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(2);
    expect(screen.getByText(esAdmin.productList.range(26, 27, 27))).toBeInTheDocument();
  });

  it('given the stock failing to load, when retried, then it shows', async () => {
    open([], { [STOCK]: [connectionLost(), answer(200, { items: [row('M', 4)], hasMore: false })] });

    expect(await screen.findByRole('alert')).toHaveTextContent(esAdmin.loadError);
    await userEvent.click(screen.getByRole('button', { name: esAdmin.retry }));

    expect(await field(LUNA_M)).toBeInTheDocument();
  });
});

describe('one row per product (UC-07, T-E8-47)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const items = [row('S', 1), row('M', 2), row('L', 3), other('M', 0)];
  const HISTORY = 'GET /api/admin/variants/{id}/stock-movements';

  it('given a size in a field, when Enter and the arrows are pressed, then the focus goes to that size of the next product, or to its first one', async () => {
    open(items);
    const medium = await field(LUNA_M);
    await userEvent.click(medium);

    await userEvent.keyboard('{Enter}');
    expect(await field('talle M de Bata')).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}');
    expect(medium).toHaveFocus();
    await userEvent.tab();
    expect(await field('talle L de Pijama Luna')).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    expect(await field('talle M de Bata')).toHaveFocus();
  });

  it('given "Poner todos los talles en…", when confirmed, then every size waits to be saved; a text is refused and "Cancelar" changes nothing', async () => {
    const { api } = open(items, { [ADJUST]: answer(201, { onHand: 3 }) });
    const more = await screen.findByRole('button', { name: messages.moreOf('Pijama Luna') });
    const choose = async () => {
      await userEvent.click(more);
      await userEvent.click(screen.getByRole('menuitem', { name: messages.setAll }));
      return within(await screen.findByRole('alertdialog', { name: messages.setAllTitle(3, 'Pijama Luna') }));
    };

    let dialog = await choose();
    expect(dialog.getByLabelText(messages.setAllUnits)).toHaveFocus();
    await userEvent.type(dialog.getByLabelText(messages.setAllUnits), 'dos{Enter}');
    expect(dialog.getByText(messages.unitsInvalid)).toBeInTheDocument();
    await userEvent.click(dialog.getByRole('button', { name: messages.setAllCancel }));
    expect(more).toHaveFocus();
    expect(await field(LUNA_M)).toHaveValue('2');

    dialog = await choose();
    await userEvent.type(dialog.getByLabelText(messages.setAllUnits), '3');
    await userEvent.click(dialog.getByRole('button', { name: messages.setAllConfirm }));
    expect(await field(LUNA_M)).toHaveValue('3');
    expect(await field(LUNA_M)).toHaveAccessibleDescription(messages.before(2));
    // The one that had 3 already does not change.
    expect(screen.getByText(messages.pending(2))).toBeInTheDocument();
    expect(api.callsTo(ADJUST)).toHaveLength(0);
    await save();

    await screen.findByText(messages.savedCount(2));
    expect(api.callsTo(ADJUST).map((call) => call.options.body)).toEqual([
      { variantId: 'v-S', quantity: 2 },
      { variantId: 'v-M', quantity: 1 },
    ]);
  });

  it('given "Movimientos", when opened with something not saved, then the panel shows each size\'s history without leaving the screen', async () => {
    const movement = (note: string) => ({ id: note, type: 'ADJUSTMENT', quantity: 2, note, userName: 'Admin', createdAt: '2026-10-13T18:00:00Z' });
    const { api } = open(items, {
      [HISTORY]: [
        answer(200, { variantId: 'v-S', onHand: 1, items: [movement('Conteo de S')], hasMore: false }),
        answer(200, { variantId: 'v-M', onHand: 2, items: [movement('Conteo de M')], hasMore: false }),
      ],
    });
    await set(LUNA_M, '7');
    await userEvent.click(screen.getByRole('button', { name: messages.moreOf('Pijama Luna') }));
    await userEvent.click(screen.getByRole('menuitem', { name: messages.history }));

    const panel = within(await screen.findByRole('dialog', { name: messages.historyOf('Pijama Luna') }));
    expect(await panel.findByText('Conteo de S')).toBeInTheDocument();
    await userEvent.click(panel.getByRole('button', { name: 'Talle M' }));
    expect(await panel.findByText('Conteo de M')).toBeInTheDocument();
    expect(api.callsTo(HISTORY).map((call) => call.options.params?.path?.id)).toEqual(['v-S', 'v-M']);
    await userEvent.click(panel.getByRole('button', { name: messages.closeHistory }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await field(LUNA_M)).toHaveValue('7');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('given hidden products, when "Ocultos" is pressed, then only they show, and pressing it again shows all', async () => {
    const { router } = open(items);
    await userEvent.click(await screen.findByRole('button', { name: `${messages.levels.HIDDEN} 1` }));

    expect(screen.queryByText('Pijama Luna')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Bata' })).toBeInTheDocument();
    expect(router.state.location.search).toBe('?filtro=HIDDEN');
    await userEvent.click(screen.getByRole('button', { name: `${messages.levels.HIDDEN} 1` }));
    expect(screen.getByRole('heading', { name: 'Pijama Luna' })).toBeInTheDocument();
  });

  it('given the CSV import, when reached, then it is off and says it is coming', async () => {
    open(items);

    const button = await screen.findByRole('button', { name: messages.importCsv });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveAttribute('title', messages.importSoon);
  });
});
