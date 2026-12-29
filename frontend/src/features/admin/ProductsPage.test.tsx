import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { es } from '../../i18n/es.ts';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { adminProduct, category, problem, signedIn, stubApi } from '../../test/adminApi.ts';
import { answer } from '../../test/catalogApi.ts';
import { answerDialog } from '../../test/answerDialog.ts';
import { renderRoute } from '../../test/renderRoute.tsx';

const messages = esAdmin.productList;
const form = esAdmin.productForm;
const noStock = esAdmin.noStock;
const categories = answer(200, [category('c-1', 'Pijamas'), category('c-2', 'Batas', false)]);

function summary(id: string, name: string, published: boolean, variantCount: number) {
  return { id, categoryId: 'c-1', name, slug: id, published, variantCount };
}

/** With everything needed to publish it. */
function complete(id: string, name: string, overrides: Record<string, unknown> = {}) {
  return {
    ...summary(id, name, false, 2),
    priced: true,
    inStock: true,
    photoCount: 2,
    availableUnits: 5,
    fromPriceCents: 1_572_100,
    coverUrl: `/uploads/${id}-400.webp`,
    ...overrides,
  };
}

const chip = (label: string, count: number) => `${label} ${String(count)}`;

const names = () => screen.getAllByRole('listitem').map((row) => within(row).getAllByRole('link')[0]?.textContent);

async function fillNewProduct() {
  await userEvent.type(await screen.findByLabelText(form.name), 'Pijama Luna');
  await userEvent.type(screen.getByLabelText(form.description), 'Pijama largo.');
  await userEvent.type(screen.getByLabelText(form.material), 'Algodón');
  await userEvent.selectOptions(screen.getByLabelText(form.season), es.filters.seasons.SUMMER);
  await userEvent.selectOptions(screen.getByLabelText(form.audience), es.audiences.KIDS);
  await userEvent.selectOptions(screen.getByLabelText(form.category), form.inactiveCategory('Batas'));
}

function open(items: unknown[], routes: Record<string, unknown> = {}, address = '/admin/productos') {
  const api = stubApi({
    'GET /api/admin/auth/me': signedIn,
    'GET /api/admin/catalog/categories': categories,
    'GET /api/admin/catalog/products': answer(200, { items, hasMore: false }),
    ...routes,
  });
  renderRoute(address);
  return api;
}

describe('product list and creation (UC-06)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given products, when the list opens, then each shows category, state and variants, and the rest of the pages are read behind (T-E8-40)', async () => {
    const api = stubApi({
      'GET /api/admin/auth/me': signedIn,
      'GET /api/admin/catalog/categories': categories,
      'GET /api/admin/catalog/products': [
        answer(200, { items: [summary('p-2', 'Pijama Sol', true, 6)], hasMore: true }),
        answer(200, { items: [summary('p-1', 'Pijama Luna', false, 1)], hasMore: false }),
      ],
    });
    renderRoute('/admin/productos');

    const sun = within((await screen.findByRole('link', { name: 'Pijama Sol' })).closest('li') as HTMLElement);
    expect(sun.getByText(messages.published)).toBeInTheDocument();
    expect(await sun.findByText(`Pijamas · ${messages.variants(6)}`)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pijama Sol' })).toHaveAttribute('href', '/admin/productos/p-2');

    expect(await screen.findByRole('link', { name: 'Pijama Luna' })).toBeInTheDocument();
    expect(screen.getByText(messages.hidden)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: chip(messages.allProducts, 2) })).toBeInTheDocument();
    expect(api.callsTo('GET /api/admin/catalog/products').map((call) => call.options.params?.query)).toEqual([
      { page: 0 },
      { page: 1 },
    ]);
  });

  it('given products at each stage, when the list opens, then each says what it lacks first or that it is ready, and the chips count and filter them (T-E1-30, T-E8-40)', async () => {
    const complete = { priced: true, inStock: true, photoCount: 2 };
    const api = stubApi({
      'GET /api/admin/auth/me': signedIn,
      'GET /api/admin/catalog/categories': categories,
      'GET /api/admin/catalog/products': answer(200, {
        items: [
          { ...summary('p-1', 'Sin stock ni fotos', false, 1), priced: true, inStock: false, photoCount: 0 },
          { ...summary('p-2', 'Sin fotos', true, 1), ...complete, photoCount: 0 },
          { ...summary('p-3', 'Completo', false, 1), ...complete },
          { ...summary('p-4', 'En la tienda', true, 1), ...complete },
        ],
        hasMore: false,
      }),
    });
    const { router } = renderRoute('/admin/productos');

    const rowOf = async (name: string) =>
      within((await screen.findByRole('link', { name })).closest('li') as HTMLElement);
    expect((await rowOf('Sin stock ni fotos')).getByText('Falta: stock +1')).toBeInTheDocument();
    expect((await rowOf('Sin fotos')).getByText('Falta: fotos')).toBeInTheDocument();
    expect((await rowOf('Completo')).getByText(messages.ready)).toBeInTheDocument();
    expect((await rowOf('En la tienda')).queryByText(messages.ready)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: chip(messages.readinessOptions.NO_PHOTOS, 2) }));
    expect(names()).toEqual(['Sin stock ni fotos', 'Sin fotos']);
    // With the published ones only, each chip counts what is left; "Todos" lets go of both.
    await userEvent.click(screen.getByRole('button', { name: chip(messages.states.PUBLISHED, 1) }));
    expect(names()).toEqual(['Sin fotos']);
    expect(router.state.location.search).toBe('?falta=NO_PHOTOS&estado=PUBLISHED');
    await userEvent.click(screen.getByRole('button', { name: chip(messages.allProducts, 4) }));
    expect(names()).toHaveLength(4);
    await userEvent.click(screen.getByRole('button', { name: chip(messages.readinessOptions.READY, 1) }));
    expect(names()).toEqual(['Completo']);
    expect(api.callsTo('GET /api/admin/catalog/products')).toHaveLength(1);
  });

  it('given filters in the address, when the list opens, then they are asked for and the fields show them (T-E8-08)', async () => {
    const robes = '6f1c2b3a-0000-4000-8000-0000000000c2';
    const api = stubApi({
      'GET /api/admin/auth/me': signedIn,
      'GET /api/admin/catalog/categories': answer(200, [category('c-1', 'Pijamas'), category(robes, 'Batas', false)]),
      'GET /api/admin/catalog/products': answer(200, { items: [], hasMore: false }),
    });
    renderRoute(`/admin/productos?buscar=coraz%C3%B3n&categoria=${robes}&estado=HIDDEN&stock=OUT`);

    expect(await screen.findByText(messages.emptyFiltered)).toBeInTheDocument();
    expect(api.callsTo('GET /api/admin/catalog/products')[0]?.options.params?.query).toEqual({
      page: 0,
      q: 'corazón',
      category: robes,
      stock: 'OUT',
    });
    expect(screen.getByLabelText(messages.search)).toHaveValue('corazón');
    expect(screen.getByRole('button', { name: chip(messages.states.HIDDEN, 0) })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText(messages.stock)).toHaveValue('OUT');
    expect(await screen.findByRole('option', { name: form.inactiveCategory('Batas') })).toBeInTheDocument();
    expect(screen.getByLabelText(messages.category)).toHaveValue(robes);
  });

  it('given values the server would refuse in the address, when the list opens, then they are left out', async () => {
    const api = stubApi({
      'GET /api/admin/auth/me': signedIn,
      'GET /api/admin/catalog/categories': categories,
      'GET /api/admin/catalog/products': answer(200, { items: [], hasMore: false }),
    });
    renderRoute('/admin/productos?buscar=a&categoria=verano&estado=DRAFT&stock=SOME');

    expect(await screen.findByText(messages.empty)).toBeInTheDocument();
    expect(api.callsTo('GET /api/admin/catalog/products')[0]?.options.params?.query).toEqual({ page: 0 });
  });

  it('given a category in the address that no longer exists, when the list opens, then the select says so', async () => {
    stubApi({
      'GET /api/admin/auth/me': signedIn,
      'GET /api/admin/catalog/categories': categories,
      'GET /api/admin/catalog/products': answer(200, { items: [], hasMore: false }),
    });
    renderRoute('/admin/productos?categoria=6f1c2b3a-0000-4000-8000-0000000000ff');

    expect(await screen.findByRole('option', { name: messages.unknownCategory })).toBeInTheDocument();
    expect(screen.getByLabelText(messages.category)).toHaveValue('6f1c2b3a-0000-4000-8000-0000000000ff');
  });

  it('given a search and a stock level, when applied, then both are asked for and stay in the address', async () => {
    const api = stubApi({
      'GET /api/admin/auth/me': signedIn,
      'GET /api/admin/catalog/categories': categories,
      'GET /api/admin/catalog/products': answer(200, { items: [summary('p-1', 'Pijama Luna', true, 2)], hasMore: false }),
    });
    const { router } = renderRoute('/admin/productos');
    const filters = within(await screen.findByRole('search', { name: messages.filters }));

    await userEvent.selectOptions(filters.getByLabelText(messages.stock), messages.stocks.LOW);
    await userEvent.type(filters.getByLabelText(messages.search), '  pp-ab12cd34 ');
    await userEvent.click(filters.getByRole('button', { name: messages.apply }));

    await vi.waitFor(() => {
      expect(api.callsTo('GET /api/admin/catalog/products').at(-1)?.options.params?.query).toEqual({
        page: 0,
        q: 'pp-ab12cd34',
        stock: 'LOW',
      });
    });
    const address = new URLSearchParams(router.state.location.search);
    expect(address.get('buscar')).toBe('pp-ab12cd34');
    expect(address.get('stock')).toBe('LOW');
    expect(filters.getByLabelText(messages.search)).toHaveAccessibleDescription(messages.searchHint);
  });

  it('given the list filtered by low stock, when a product opens and its back link is followed, then the list is still filtered', async () => {
    stubApi({
      'GET /api/admin/auth/me': signedIn,
      'GET /api/admin/catalog/categories': categories,
      'GET /api/admin/catalog/products': answer(200, { items: [summary('p-1', 'Pijama Luna', true, 2)], hasMore: false }),
      'GET /api/admin/catalog/products/{id}': answer(200, adminProduct()),
    });
    const { router } = renderRoute('/admin/productos?estado=PUBLISHED&stock=LOW');

    await userEvent.click(await screen.findByRole('link', { name: 'Pijama Luna' }));
    const back = await screen.findByRole('link', { name: esAdmin.productEdit.backToList });
    expect(back).toHaveAttribute('href', '/admin/productos?estado=PUBLISHED&stock=LOW');
    await userEvent.click(back);

    expect(router.state.location.search).toBe('?estado=PUBLISHED&stock=LOW');
    expect(await screen.findByLabelText(messages.stock)).toHaveValue('LOW');
  });

  it('given a product or the new product page opened from its address, when shown, then the back link goes to the whole list', async () => {
    stubApi({
      'GET /api/admin/auth/me': signedIn,
      'GET /api/admin/catalog/categories': categories,
      'GET /api/admin/catalog/products/{id}': answer(200, adminProduct()),
    });
    renderRoute('/admin/productos/p-1');

    expect(await screen.findByRole('link', { name: esAdmin.productEdit.backToList })).toHaveAttribute(
      'href',
      '/admin/productos',
    );
  });

  it('given "Nuevo producto" opened from a filtered list, when the product is created, then its back link keeps the filters', async () => {
    stubApi({
      'GET /api/admin/auth/me': signedIn,
      'GET /api/admin/catalog/categories': categories,
      'GET /api/admin/catalog/products': answer(200, { items: [], hasMore: false }),
      'POST /api/admin/catalog/products': answer(201, adminProduct({ categoryId: 'c-2', season: 'SUMMER', audience: 'KIDS' })),
    });
    renderRoute('/admin/productos?stock=OUT');

    await userEvent.click(await screen.findByRole('link', { name: messages.create }));
    expect(await screen.findByRole('link', { name: esAdmin.productEdit.backToList })).toHaveAttribute(
      'href',
      '/admin/productos?stock=OUT',
    );
    await fillNewProduct();
    await userEvent.click(screen.getByRole('button', { name: form.create }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Pijama Luna' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: esAdmin.productEdit.backToList })).toHaveAttribute(
      'href',
      '/admin/productos?stock=OUT',
    );
  });

  it('given a search of one letter, when submitted, then the field says why and nothing is asked for', async () => {
    const api = stubApi({
      'GET /api/admin/auth/me': signedIn,
      'GET /api/admin/catalog/categories': categories,
      'GET /api/admin/catalog/products': answer(200, { items: [], hasMore: false }),
    });
    renderRoute('/admin/productos');
    await screen.findByText(messages.empty);

    await userEvent.type(screen.getByLabelText(messages.search), 'a');
    await userEvent.click(screen.getByRole('button', { name: messages.apply }));

    const field = screen.getByLabelText(messages.search);
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveFocus();
    expect(field).toHaveAccessibleDescription(`${messages.searchHint} ${messages.searchInvalid}`);
    expect(api.callsTo('GET /api/admin/catalog/products')).toHaveLength(1);
  });

  it('given a complete product, when listed, then it shows its cover, price, units and its page in the store; without a photo, the chibi (T-E8-40)', async () => {
    open([complete('p-1', 'Pijama Luna', { published: true }), complete('p-2', 'Bata', { photoCount: 0, coverUrl: null, fromPriceCents: null, priced: false })]);

    const luna = (await screen.findByRole('link', { name: 'Pijama Luna' })).closest('li') as HTMLElement;
    const cover = luna.querySelector('img');
    expect(cover).toHaveAttribute('src', '/uploads/p-1-400.webp');
    expect(cover).toHaveAttribute('loading', 'lazy');
    expect(cover).toHaveAttribute('width', '56');
    expect(within(luna).getByText('Desde $ 15.721')).toBeInTheDocument();
    expect(within(luna).getByText('5 disponibles')).toBeInTheDocument();
    expect(within(luna).getByRole('link', { name: messages.viewInStore('Pijama Luna') })).toHaveAttribute('href', '/producto/p-1');
    const bata = (await screen.findByRole('link', { name: 'Bata' })).closest('li') as HTMLElement;
    expect(bata.querySelector('img')).toBeNull();
    expect(within(bata).getByText(messages.noPrice)).toBeInTheDocument();
    expect(within(bata).queryByRole('link', { name: messages.viewInStore('Bata') })).not.toBeInTheDocument();
  });

  it('given products without stock, when listed, then it is said once: in red for a published one, calmly for a hidden one (T-E8-55)', async () => {
    const out = { inStock: false, availableUnits: 0 };
    open([
      complete('p-1', 'Publicado', { ...out, published: true }),
      complete('p-2', 'Escondido', out),
      complete('p-3', 'Sin nada', { ...out, priced: false, fromPriceCents: null }),
    ]);
    const rowOf = async (name: string) => within((await screen.findByRole('link', { name })).closest('li') as HTMLElement);
    const noUnits = esAdmin.stockOverview.availableUnits(0);

    const published = await rowOf('Publicado');
    expect(published.getByText(noUnits)).toHaveClass('none');
    expect(published.queryByText(/Falta/)).not.toBeInTheDocument();
    const hidden = await rowOf('Escondido');
    expect(hidden.queryByText(noUnits)).not.toBeInTheDocument();
    expect(hidden.getByText('Falta: stock').closest('[data-tone]')).toHaveAttribute('data-tone', 'off');
    const bare = await rowOf('Sin nada');
    expect(bare.getByText(noUnits)).not.toHaveClass('none');
    expect(bare.getByText('Falta: precio +1').closest('[data-tone]')).toHaveAttribute('data-tone', 'wait');
  });

  it('given the switch of a row, when pressed, then the product is published without reading the list again; one the server refuses says why (T-E8-40)', async () => {
    const api = open([complete('p-1', 'Pijama Luna'), complete('p-2', 'Bata', { priced: false })], {
      'POST /api/admin/catalog/products/{id}/publish': [answer(200, adminProduct({ published: true })), problem(409)],
    });
    const luna = await screen.findByRole('switch', { name: messages.publishedSwitch('Pijama Luna') });
    expect(luna).not.toBeChecked();

    await userEvent.click(luna);
    await vi.waitFor(() => {
      expect(luna).toBeChecked();
    });
    const bata = screen.getByRole('switch', { name: messages.publishedSwitch('Bata') });
    await userEvent.click(bata);

    expect(await screen.findByRole('alert')).toHaveTextContent(esAdmin.productEdit.needsPricedVariant);
    expect(bata).not.toBeChecked();
    expect(api.callsTo('GET /api/admin/catalog/products')).toHaveLength(1);
  });

  it('given a product without photos, when its switch is pressed, then it asks as its page does and "no" changes nothing (T-E8-40)', async () => {
    const api = open([complete('p-1', 'Pijama Luna', { photoCount: 0 })]);

    await userEvent.click(await screen.findByRole('switch', { name: messages.publishedSwitch('Pijama Luna') }));

    await answerDialog('Este producto no tiene fotos', esAdmin.cancel);
    expect(api.callsTo('POST /api/admin/catalog/products/{id}/publish')).toHaveLength(0);
  });

  it('given a product without stock, when its switch is pressed, then the dialog starts on "Cargar stock", Escape changes nothing, and it leads to its stock (T-E8-54)', async () => {
    const api = open([complete('p-1', 'Pijama Luna', { inStock: false, availableUnits: 0, photoCount: 0 })], { 'GET /api/admin/stock': answer(200, { items: [], hasMore: false }) });
    const toggle = await screen.findByRole('switch', { name: messages.publishedSwitch('Pijama Luna') });

    await userEvent.click(toggle);
    const dialog = await screen.findByRole('dialog', { name: noStock.title });
    expect(dialog).toHaveAccessibleDescription(`${noStock.text} ${noStock.noPhotosEither}`);
    const load = within(dialog).getByRole('link', { name: noStock.loadStock });
    expect(load).toHaveFocus();
    expect(load).toHaveAttribute('href', '/admin/stock?buscar=Pijama+Luna');
    // jsdom sends no `cancel` on Escape; browsers do.
    fireEvent(dialog, new Event('cancel', { cancelable: true }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await vi.waitFor(() => {
      expect(toggle).toHaveFocus();
    });
    expect(toggle).not.toBeChecked();
    expect(api.callsTo('POST /api/admin/catalog/products/{id}/publish')).toHaveLength(0);
  });

  it('given two of three ticked without stock, when published together, then the dialog says how many and "Publicar igual" publishes the hidden ones (T-E8-54)', async () => {
    const out = { inStock: false, availableUnits: 0 };
    const api = open(
      [complete('p-1', 'Pijama Luna', out), complete('p-2', 'Bata', out), complete('p-3', 'Medias', { published: true })],
      { 'POST /api/admin/catalog/products/{id}/publish': answer(200, adminProduct({ published: true })) },
    );
    await userEvent.click(await screen.findByRole('checkbox', { name: messages.selectPage }));
    expect(screen.getByRole('button', { name: messages.bulk.hide(1) })).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: messages.bulk.publish(2) }));

    const dialog = await screen.findByRole('dialog', { name: '2 de los 3 productos que elegiste no tienen stock' });
    expect(dialog).toHaveAccessibleDescription(`${noStock.textMany} ${noStock.already(1)}`);
    expect(within(dialog).getByRole('link', { name: noStock.loadStock })).toHaveAttribute('href', '/admin/stock?filtro=OUT');
    await answerDialog('2 de los 3 productos que elegiste no tienen stock', noStock.publishAnyway, 'dialog');

    expect(await screen.findByText(messages.bulk.done.publish(2))).toBeInTheDocument();
    expect(api.callsTo('POST /api/admin/catalog/products/{id}/publish')).toHaveLength(2);
  });

  it('given three ticked, when published together, then it asks first, says how many were and which was not and why, which stays ticked (T-E8-40)', async () => {
    const api = open(
      [complete('p-1', 'Pijama Luna'), complete('p-2', 'Bata', { priced: false }), complete('p-3', 'Medias', { published: true })],
      { 'POST /api/admin/catalog/products/{id}/publish': [answer(200, adminProduct({ published: true })), problem(409)] },
    );
    await userEvent.click(await screen.findByRole('checkbox', { name: messages.selectPage }));
    const bar = within(screen.getByRole('region', { name: messages.bulk.label }));
    expect(bar.getByRole('status')).toHaveTextContent(messages.bulk.selected(3));

    await userEvent.click(bar.getByRole('button', { name: messages.bulk.publish(2) }));

    expect(await screen.findByRole('alertdialog')).toHaveAccessibleDescription('Sin precio, no se van a poder publicar: 1.');
    await answerDialog('¿Publicar 2 productos?', 'Publicar');
    expect(await screen.findByText(messages.bulk.done.publish(1))).toBeInTheDocument();
    expect(screen.getByText(`: ${messages.bulk.reasons.needsPrice}`)).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: messages.select('Bata') })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: messages.select('Pijama Luna') })).not.toBeChecked();
    expect(api.callsTo('POST /api/admin/catalog/products/{id}/publish').map((call) => call.options.params?.path?.id)).toEqual(['p-1', 'p-2']);
  });

  it('given one ticked, when moved to a category, then its other details go back as they were (T-E8-40)', async () => {
    const api = open([complete('p-1', 'Pijama Luna')], {
      'GET /api/admin/catalog/products/{id}': answer(200, adminProduct()),
      'PUT /api/admin/catalog/products/{id}': answer(200, adminProduct({ categoryId: 'c-2' })),
    });
    await userEvent.click(await screen.findByRole('checkbox', { name: messages.select('Pijama Luna') }));
    await userEvent.selectOptions(screen.getByRole('combobox', { name: messages.bulk.category(1) }), 'c-2');
    await answerDialog('¿Pasar 1 producto a "Batas"?', 'Cambiar categoría');

    expect(await screen.findByText(messages.bulk.done.category(1))).toBeInTheDocument();
    expect(await screen.findByText(`Batas · ${messages.variants(2)}`)).toBeInTheDocument();
    expect(api.callsTo('PUT /api/admin/catalog/products/{id}')[0]?.options.body).toEqual({
      categoryId: 'c-2',
      name: 'Pijama Luna',
      description: 'Pijama largo.',
      material: 'Algodón',
      season: 'WINTER',
      audience: 'UNISEX',
    });
  });

  it('given 60 products, when sorted and paged, then 50 show at a time and the order stays in the address (T-E8-40)', async () => {
    const many = Array.from({ length: 60 }, (_, index) =>
      complete(`p-${String(index)}`, `Pijama ${String(60 - index)}`, { availableUnits: index === 30 ? 0 : 9 }));
    open(many, {}, '/admin/productos?orden=leastStock');

    await screen.findByRole('link', { name: 'Pijama 30' });
    expect(names()).toHaveLength(50);
    expect(names()[0]).toBe('Pijama 30');
    await userEvent.selectOptions(screen.getByLabelText(messages.sort), messages.sorts.name);
    expect(names().slice(0, 2)).toEqual(['Pijama 1', 'Pijama 2']);
    await userEvent.click(screen.getByRole('button', { name: messages.next }));

    expect(names()).toHaveLength(10);
    expect(screen.getByText(messages.range(51, 60, 60))).toBeInTheDocument();
  });

  it('given the details of a new product, when created, then it is sent and opens to add variants', async () => {
    const created = adminProduct({ categoryId: 'c-2', season: 'SUMMER', audience: 'KIDS' });
    const api = stubApi({
      'GET /api/admin/auth/me': signedIn,
      'GET /api/admin/catalog/categories': categories,
      'POST /api/admin/catalog/products': answer(201, created),
    });
    const { router } = renderRoute('/admin/productos/nuevo');

    await fillNewProduct();
    await userEvent.click(screen.getByRole('button', { name: form.create }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Pijama Luna' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/productos/p-1');
    expect(api.callsTo('POST /api/admin/catalog/products')[0]?.options.body).toEqual({
      categoryId: 'c-2',
      name: 'Pijama Luna',
      description: 'Pijama largo.',
      material: 'Algodón',
      season: 'SUMMER',
      audience: 'KIDS',
    });
  });

  it('given invalid fields, when created, then the fields the server refused are marked', async () => {
    stubApi({
      'GET /api/admin/auth/me': signedIn,
      'GET /api/admin/catalog/categories': categories,
      'POST /api/admin/catalog/products': problem(422, { fields: ['MATERIAL', 'NAME'] }),
    });
    renderRoute('/admin/productos/nuevo');

    await fillNewProduct();
    await userEvent.click(screen.getByRole('button', { name: form.create }));

    expect(await screen.findByRole('alert')).toHaveTextContent(form.invalid);
    expect(screen.getByLabelText(form.name)).toHaveAccessibleDescription(form.errors.NAME);
    expect(screen.getByLabelText(form.material)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(form.description)).toHaveAttribute('aria-invalid', 'false');
  });

  it('given a name whose slug another product uses, when created, then the slug is shown', async () => {
    stubApi({
      'GET /api/admin/auth/me': signedIn,
      'GET /api/admin/catalog/categories': categories,
      'POST /api/admin/catalog/products': problem(409, { slug: 'pijama-luna' }),
    });
    renderRoute('/admin/productos/nuevo');

    await fillNewProduct();
    await userEvent.click(screen.getByRole('button', { name: form.create }));

    expect(await screen.findByRole('alert')).toHaveTextContent(form.slugUsed('pijama-luna'));
  });

  it('given no categories, when creating a product, then it asks to create a category first', async () => {
    stubApi({ 'GET /api/admin/auth/me': signedIn, 'GET /api/admin/catalog/categories': answer(200, []) });

    renderRoute('/admin/productos/nuevo');

    expect(await screen.findByText(form.needsCategory)).toBeInTheDocument();
    expect(screen.queryByLabelText(form.name)).not.toBeInTheDocument();
  });
});
