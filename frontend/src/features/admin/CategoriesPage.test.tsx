import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { category, problem, signedIn, stubApi, type RequestOptions } from '../../test/adminApi.ts';
import { answer } from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';

const messages = esAdmin.categoryList;
const pijamas = category('c-1', 'Pijamas');
const batas = category('c-2', 'Batas', false);
const listed = answer(200, [pijamas, batas]);

/** T-E8-45: two products in Pijamas, one of them hidden, and none in Batas; only Pijamas has a size guide. */
const products = answer(200, {
  items: [
    { id: 'p-1', categoryId: 'c-1', name: 'Luna', slug: 'luna', published: false, coverUrl: '/uploads/oculto.webp' },
    { id: 'p-2', categoryId: 'c-1', name: 'Sol', slug: 'sol', published: true, coverUrl: '/uploads/sol.webp' },
  ],
  hasMore: false,
});
const guideOf = ({ params }: RequestOptions) =>
  answer(200, params?.path?.id === 'c-1'
    ? { category: { id: 'c-1', name: 'Pijamas' }, guide: { columns: ['Edad'], rows: [{ size: 'M', values: ['8'] }], note: null } }
    : { category: { id: 'c-2', name: 'Batas' }, guide: null });

function stub(routes: Record<string, unknown> = {}) {
  return stubApi({
    'GET /api/admin/auth/me': signedIn,
    'GET /api/admin/catalog/categories': listed,
    'GET /api/admin/catalog/products': products,
    'GET /api/admin/catalog/categories/{id}/size-guide': guideOf,
    ...routes,
  });
}

/** The names in the order they show. */
const names = () => screen.getAllByRole('listitem').map((item) => within(item).getByRole('button', { name: /, renombrar$/ }).textContent);

async function findRow(name: string) {
  await screen.findByText(name);
  return rowOf(name);
}

/** Opens a row's "⋯" and presses one of its actions. */
async function choose(name: string, action: string) {
  await userEvent.click((await findRow(name)).getByRole('button', { name: messages.more(name) }));
  await userEvent.click(screen.getByRole('menuitem', { name: new RegExp(`^${action}`) }));
}

function rowOf(name: string) {
  const row = screen.getByText(name).closest('li');
  if (row === null) {
    throw new Error(`No row for ${name}`);
  }
  return within(row);
}

describe('category management (UC-05, T-E8-45)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given categories, when the page opens, then every one shows by position with its state', async () => {
    stub();

    renderRoute('/admin/categorias');

    await findRow('Pijamas');
    expect(names()).toEqual(['Pijamas', 'Batas']);
    expect(rowOf('Batas').getByText(messages.hiddenInStore)).toBeInTheDocument();
    expect(rowOf('Batas').getByRole('switch', { name: messages.activeOf('Batas') })).not.toBeChecked();
    expect(rowOf('Pijamas').queryByText(messages.hiddenInStore)).not.toBeInTheDocument();
    expect(rowOf('Pijamas').getByRole('switch')).toBeChecked();
  });

  it('given the products and the guides, when the rows show, then each counts its products, hidden ones too, shows a published cover and says whether it has a guide', async () => {
    const api = stub();
    const { container } = renderRoute('/admin/categorias');

    const link = await screen.findByRole('link', { name: messages.productsOf(2, 'Pijamas') });
    expect(link).toHaveAttribute('href', '/admin/productos?categoria=c-1');
    expect(rowOf('Batas').getByText(messages.products(0))).toBeInTheDocument();
    expect(container.querySelector('li img')).toHaveAttribute('src', '/uploads/sol.webp');
    expect(await screen.findByRole('link', { name: messages.sizeGuideOf('Pijamas', true) })).toHaveTextContent(messages.withGuide);
    expect(screen.getByRole('link', { name: messages.sizeGuideOf('Batas', false) })).toHaveTextContent(messages.withoutGuide);
    expect(api.callsTo('GET /api/admin/catalog/products')).toHaveLength(1);
  });

  it('given the products cannot be read, when the rows show, then the count is left out and the rest works', async () => {
    stub({ 'GET /api/admin/catalog/products': answer(500) });
    renderRoute('/admin/categorias');

    const row = await findRow('Pijamas');
    expect(row.queryByText(/producto/)).not.toBeInTheDocument();
    expect(row.getByRole('switch')).toBeInTheDocument();
  });

  it('given a category, when its row is shown, then it links to the category size guide (RNF-31.5)', async () => {
    stub();

    renderRoute('/admin/categorias');

    const row = await findRow('Batas');
    expect(await row.findByRole('link', { name: messages.sizeGuideOf('Batas', false) })).toHaveAttribute(
      'href',
      '/admin/categorias/c-2/guia-de-talles',
    );
  });

  it('given an existing category name, when another with the same slug is created, then it is rejected with a clear message', async () => {
    const api = stub({
      'POST /api/admin/catalog/categories': problem(409, { slug: 'pijamas' }),
    });
    renderRoute('/admin/categorias');

    await userEvent.type(await screen.findByLabelText(messages.newName), 'Pijamas');
    await userEvent.click(screen.getByRole('button', { name: messages.create }));

    expect(await screen.findByRole('alert')).toHaveTextContent(messages.slugUsed('pijamas'));
    expect(api.callsTo('POST /api/admin/catalog/categories')[0]?.options.body).toEqual({ name: 'Pijamas' });
    // Under its field, which keeps the name and the focus.
    const field = screen.getByLabelText(messages.newName);
    expect(field).toHaveValue('Pijamas');
    expect(field).toHaveAccessibleDescription(messages.slugUsed('pijamas'));
    expect(field).toHaveFocus();
  });

  it('given a new name, when created, then the field empties and the list reloads', async () => {
    const api = stub({
      'GET /api/admin/catalog/categories': [listed, answer(200, [pijamas, batas, category('c-3', 'Medias')])],
      'POST /api/admin/catalog/categories': answer(201, category('c-3', 'Medias')),
    });
    renderRoute('/admin/categorias');

    await userEvent.type(await screen.findByLabelText(messages.newName), 'Medias{Enter}');

    expect(await screen.findByText('Medias')).toBeInTheDocument();
    expect(screen.getByLabelText(messages.newName)).toHaveValue('');
    expect(screen.getByLabelText(messages.newName)).toHaveFocus();
    expect(api.callsTo('GET /api/admin/catalog/categories')).toHaveLength(2);
  });

  it('given a category with products, when its menu opens, then "Eliminar" says why it cannot be chosen and nothing is sent', async () => {
    const api = stub();
    renderRoute('/admin/categorias');
    await screen.findByRole('link', { name: messages.productsOf(2, 'Pijamas') });

    await choose('Pijamas', messages.delete);

    const remove = screen.getByRole('menuitem', { name: new RegExp(`^${messages.delete}`) });
    expect(remove).toHaveAttribute('aria-disabled', 'true');
    expect(remove).toHaveTextContent('Tiene 2 productos, desactivala');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(api.callsTo('DELETE /api/admin/catalog/categories/{id}')).toHaveLength(0);
  });

  it('given a category whose products are not known, when the server refuses its deletion, then the message offers to deactivate it', async () => {
    stub({ 'GET /api/admin/catalog/products': answer(500), 'DELETE /api/admin/catalog/categories/{id}': problem(409) });
    renderRoute('/admin/categorias');

    await choose('Pijamas', messages.delete);
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: messages.delete }));

    expect(await screen.findByRole('alert')).toHaveTextContent(messages.hasProducts);
  });

  it('given the question before deleting, when it is cancelled, then nothing is sent; when confirmed, the category is deleted', async () => {
    const api = stub({ 'DELETE /api/admin/catalog/categories/{id}': answer(204) });
    renderRoute('/admin/categorias');

    await choose('Batas', messages.delete);
    const question = screen.getByRole('alertdialog', { name: messages.confirmDelete('Batas') });
    expect(within(question).getByRole('button', { name: esAdmin.cancel })).toHaveFocus();
    await userEvent.click(within(question).getByRole('button', { name: esAdmin.cancel }));
    expect(api.callsTo('DELETE /api/admin/catalog/categories/{id}')).toHaveLength(0);

    await choose('Batas', messages.delete);
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: messages.delete }));

    await waitFor(() => {
      expect(api.callsTo('DELETE /api/admin/catalog/categories/{id}')[0]?.options.params?.path).toEqual({ id: 'c-2' });
    });
  });

  it('given the first category, when "Bajar" is chosen, then the whole new order is sent and "Subir" was off', async () => {
    const api = stub({ 'PUT /api/admin/catalog/categories/order': answer(200, [batas, pijamas]) });
    renderRoute('/admin/categorias');
    const more = (await findRow('Pijamas')).getByRole('button', { name: messages.more('Pijamas') });

    more.focus();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByRole('menuitem', { name: messages.rename })).toHaveFocus();
    expect(screen.getByRole('menuitem', { name: messages.moveUp })).toHaveAttribute('aria-disabled', 'true');
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{Enter}');

    expect(api.callsTo('PUT /api/admin/catalog/categories/order')[0]?.options.body).toEqual({ categoryIds: ['c-2', 'c-1'] });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: messages.more('Pijamas') })).toHaveFocus();
  });

  it('given a new order the server refuses, when it answers, then the rows go back to their places and a message says so', async () => {
    let refuse: (reply: unknown) => void = () => undefined;
    stub({ 'PUT /api/admin/catalog/categories/order': () => new Promise((resolve) => { refuse = resolve; }) });
    renderRoute('/admin/categorias');

    await choose('Pijamas', messages.moveDown);

    // Shown at once, before the server answers.
    await waitFor(() => {
      expect(names()).toEqual(['Batas', 'Pijamas']);
    });
    refuse(problem(500));
    expect(await screen.findByRole('alert')).toHaveTextContent(esAdmin.actionError);
    expect(names()).toEqual(['Pijamas', 'Batas']);
  });

  it('given a row dragged by its handle over the next one, when it is dropped, then the whole new order is sent once', async () => {
    const api = stub({ 'PUT /api/admin/catalog/categories/order': answer(200, [batas, pijamas]) });
    renderRoute('/admin/categorias');
    await findRow('Pijamas');
    // jsdom lays nothing out: rows of 60 px, one under the other.
    for (const [index, item] of screen.getAllByRole('listitem').entries()) {
      item.getBoundingClientRect = () => ({ top: index * 60, height: 60 }) as DOMRect;
    }
    const handle = screen.getAllByTitle(messages.drag)[0] as HTMLElement;
    handle.setPointerCapture = () => undefined;

    fireEvent.pointerDown(handle, { button: 0, clientY: 200 });
    fireEvent.pointerMove(handle, { clientY: 270 });
    fireEvent.pointerUp(handle, { clientY: 270 });

    await waitFor(() => {
      expect(api.callsTo('PUT /api/admin/catalog/categories/order').map((call) => call.options.body)).toEqual([{ categoryIds: ['c-2', 'c-1'] }]);
    });
  });

  it('given an inactive category, when activated, then it is sent to the server', async () => {
    const api = stub({
      'POST /api/admin/catalog/categories/{id}/activate': answer(200, category('c-2', 'Batas')),
    });
    renderRoute('/admin/categorias');

    await userEvent.click((await findRow('Batas')).getByRole('switch'));

    expect(await screen.findByRole('status')).toHaveTextContent(esAdmin.saved);
    expect(api.callsTo('POST /api/admin/catalog/categories/{id}/activate')[0]?.options.params?.path).toEqual({
      id: 'c-2',
    });
  });

  it('given a category, when its name is pressed and Enter saves, then the new name is sent and the field closes', async () => {
    const api = stub({ 'PATCH /api/admin/catalog/categories/{id}': answer(200, category('c-1', 'Pijamas de invierno')) });
    renderRoute('/admin/categorias');

    await userEvent.click(await screen.findByRole('button', { name: messages.renameOf('Pijamas') }));
    const field = screen.getByLabelText(messages.renameLabel('Pijamas'));
    await userEvent.clear(field);
    await userEvent.type(field, 'Pijamas de invierno{Enter}');

    expect(await screen.findByRole('status')).toHaveTextContent(esAdmin.saved);
    expect(screen.queryByLabelText(messages.renameLabel('Pijamas'))).not.toBeInTheDocument();
    expect(api.callsTo('PATCH /api/admin/catalog/categories/{id}')[0]?.options.body).toEqual({ name: 'Pijamas de invierno' });
  });

  it('given the name being changed, when Escape is pressed, then nothing is sent and the focus goes back to it; a refused name says why under its field', async () => {
    const api = stub({ 'PATCH /api/admin/catalog/categories/{id}': problem(409, { slug: 'batas' }) });
    renderRoute('/admin/categorias');

    await choose('Pijamas', messages.rename);
    expect(screen.getByLabelText(messages.renameLabel('Pijamas'))).toHaveFocus();
    await userEvent.keyboard('Otro{Escape}');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: messages.renameOf('Pijamas') })).toHaveFocus();
    });
    expect(api.callsTo('PATCH /api/admin/catalog/categories/{id}')).toHaveLength(0);

    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard('Batas{Enter}');

    expect(await screen.findByRole('alert')).toHaveTextContent(messages.slugUsed('batas'));
    expect(screen.getByLabelText(messages.renameLabel('Pijamas'))).toBeInvalid();
  });
});
