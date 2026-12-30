import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { components } from '../../api/schema.d.ts';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { signedIn, stubApi } from '../../test/adminApi.ts';
import { answer } from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';

type Row = components['schemas']['ActivityEntryResponse'];

const messages = esAdmin.activityList;
const LIST = 'GET /api/admin/activity';

function row(id: string, overrides: Partial<Row> = {}): Row {
  return {
    id,
    occurredAt: '2026-10-15T18:30:00Z',
    area: 'CATALOG',
    action: 'VARIANT_UPDATED',
    subject: { type: 'VARIANT', id: 'v-1', label: 'PP-AB12CD34' },
    changes: [{ field: 'price', before: '$20.000', after: '$22.000' }],
    ...overrides,
  };
}

function card(title: string) {
  return within(screen.getAllByText(title)[0]?.closest('li') as HTMLElement);
}

describe('the activity log in the back office (UC-37)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given a price change, when Actividad opens, then it shows the action, the area, the time, the SKU and the prices', async () => {
    stubApi({
      'GET /api/admin/auth/me': signedIn,
      [LIST]: answer(200, { items: [row('a-1')], hasMore: false }),
    });
    renderRoute('/admin/actividad');

    await screen.findByText(messages.actions.VARIANT_UPDATED);
    const entry = card(messages.actions.VARIANT_UPDATED);
    expect(entry.getByText(messages.areas.CATALOG)).toBeInTheDocument();
    expect(entry.getByText('15/10/2026, 15:30')).toHaveAttribute('datetime', '2026-10-15T18:30:00.000Z');
    expect(entry.getByText('PP-AB12CD34')).toBeInTheDocument();
    expect(entry.queryByRole('link', { name: 'PP-AB12CD34' })).not.toBeInTheDocument();
    expect(entry.getByText('Precio: $20.000 → $22.000')).toBeInTheDocument();
  });

  it('given entries of two administrators, when listed, then each says who did it, and one without a name says nobody', async () => {
    stubApi({
      'GET /api/admin/auth/me': signedIn,
      [LIST]: answer(200, {
        items: [
          row('a-1', { administrator: 'Dueña' }),
          row('a-2', {
            area: 'ACCOUNT',
            action: 'ADMINISTRATOR_DISABLED',
            administrator: 'Socia',
            subject: { type: 'ADMINISTRATOR', id: 'admin-3', label: 'Tercera' },
            changes: [],
          }),
          row('a-3', { action: 'PRODUCT_HIDDEN' }),
          row('a-4', {
            area: 'ACCOUNT',
            action: 'ADMIN_SIGNED_IN',
            administrator: 'Socia',
            subject: { type: 'ADMINISTRATOR', id: 'admin-2', label: 'Socia' },
            changes: [],
          }),
        ],
        hasMore: false,
      }),
    });
    renderRoute('/admin/actividad');

    await screen.findByText(messages.actions.VARIANT_UPDATED);
    expect(card(messages.actions.VARIANT_UPDATED).getByText(messages.by('Dueña'))).toBeInTheDocument();
    const disabled = card(messages.actions.ADMINISTRATOR_DISABLED);
    expect(disabled.getByText(messages.by('Socia'))).toBeInTheDocument();
    expect(disabled.getByText('Tercera')).toBeInTheDocument();
    const signIn = card(messages.actions.ADMIN_SIGNED_IN);
    expect(signIn.getByText(messages.by('Socia'))).toBeInTheDocument();
    expect(signIn.queryByText('Socia')).not.toBeInTheDocument();
    expect(card(messages.actions.PRODUCT_HIDDEN).queryByText(/^por /)).not.toBeInTheDocument();
  });

  it('given entries about a product and an order, when listed, then each label links to its screen', async () => {
    stubApi({
      'GET /api/admin/auth/me': signedIn,
      [LIST]: answer(200, {
        items: [
          row('a-1', {
            action: 'PRODUCT_HIDDEN',
            subject: { type: 'PRODUCT', id: 'p-1', label: 'Pijama Luna' },
            changes: [],
          }),
          row('a-2', {
            area: 'ORDERS',
            action: 'ORDER_STATUS_CHANGED',
            subject: { type: 'ORDER', id: 'o-1', label: '#1001' },
            changes: [{ field: 'status', before: 'PREPARING', after: 'SHIPPED' }],
          }),
        ],
        hasMore: false,
      }),
    });
    renderRoute('/admin/actividad');

    expect(await screen.findByRole('link', { name: 'Pijama Luna' })).toHaveAttribute('href', '/admin/productos/p-1');
    expect(screen.getByRole('link', { name: '#1001' })).toHaveAttribute('href', '/admin/pedidos/o-1');
    expect(card(messages.actions.PRODUCT_HIDDEN).queryByRole('list')).not.toBeInTheDocument();
  });

  it('given a change that set a value and one that cleared it, when listed, then the missing side shows a dash', async () => {
    stubApi({
      'GET /api/admin/auth/me': signedIn,
      [LIST]: answer(200, {
        items: [
          row('a-1', {
            action: 'TRACKING_NUMBER_CORRECTED',
            subject: { type: 'ORDER', id: 'o-1', label: '#1001' },
            changes: [
              { field: 'trackingNumber', before: null, after: 'AR123' },
              { field: 'note', before: 'x', after: null },
            ],
          }),
        ],
        hasMore: false,
      }),
    });
    renderRoute('/admin/actividad');

    expect(await screen.findByText('Número de seguimiento: — → AR123')).toBeInTheDocument();
    expect(screen.getByText('note: x → —')).toBeInTheDocument();
  });

  it('given catalog changes recorded as names, when listed, then the fields and their values show in Spanish', async () => {
    stubApi({
      'GET /api/admin/auth/me': signedIn,
      [LIST]: answer(200, {
        items: [
          row('a-1', {
            action: 'PRODUCT_UPDATED',
            subject: { type: 'PRODUCT', id: 'p-1', label: 'Pijama Sol' },
            changes: [
              { field: 'season', before: 'SUMMER', after: 'WINTER' },
              { field: 'audience', before: 'WOMEN', after: 'KIDS' },
            ],
          }),
          row('a-2', { changes: [{ field: 'active', before: 'true', after: 'false' }] }),
        ],
        hasMore: false,
      }),
    });
    renderRoute('/admin/actividad');

    expect(await screen.findByText('Temporada: Verano → Invierno')).toBeInTheDocument();
    expect(screen.getByText('Público: Mujer → Niños')).toBeInTheDocument();
    expect(screen.getByText('Activa: Sí → No')).toBeInTheDocument();
  });

  it('given stock, order and coupon changes (T-E8-03), when listed, then their fields and values show in Spanish', async () => {
    stubApi({
      'GET /api/admin/auth/me': signedIn,
      [LIST]: answer(200, {
        items: [
          row('a-1', {
            area: 'STOCK',
            action: 'STOCK_ADJUSTED',
            changes: [
              { field: 'quantity', before: null, after: '+5' },
              { field: 'stock', before: '3', after: '8' },
            ],
          }),
          row('a-2', {
            area: 'ORDERS',
            action: 'ORDER_STATUS_CHANGED',
            subject: { type: 'ORDER', id: 'o-1', label: '#1001' },
            changes: [
              { field: 'status', before: 'PAID', after: 'CANCELLED' },
              { field: 'restock', before: null, after: 'true' },
            ],
          }),
          row('a-3', {
            area: 'PROMOTIONS',
            action: 'COUPON_UPDATED',
            subject: { type: 'COUPON', id: 'c-1', label: 'VERANO15' },
            changes: [
              { field: 'type', before: 'PERCENTAGE', after: 'FIXED_AMOUNT' },
              { field: 'value', before: '10%', after: '$5.000' },
              { field: 'scopeProducts', before: '1', after: '1' },
            ],
          }),
        ],
        hasMore: false,
      }),
    });
    renderRoute('/admin/actividad');

    expect(await screen.findByText('Cantidad: — → +5')).toBeInTheDocument();
    expect(screen.getByText('Stock: 3 → 8')).toBeInTheDocument();
    expect(screen.getByText('Estado: Pagado → Cancelado')).toBeInTheDocument();
    expect(screen.getByText('Stock devuelto: — → Sí')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'VERANO15' })).toHaveAttribute('href', '/admin/cupones');
    expect(screen.getByText('Tipo: Porcentaje → Monto fijo')).toBeInTheDocument();
    expect(screen.getByText('Descuento: 10% → $5.000')).toBeInTheDocument();
    expect(screen.getByText('Productos del cupón: 1 → 1')).toBeInTheDocument();
  });

  it('given shipping changes, when listed, then a province shows by its name and the threshold links to Envíos', async () => {
    stubApi({
      'GET /api/admin/auth/me': signedIn,
      [LIST]: answer(200, {
        items: [
          row('a-1', {
            area: 'SHIPPING',
            action: 'SHIPPING_ZONES_CHANGED',
            subject: { type: 'SHIPPING', id: null, label: 'SANTA_FE' },
            changes: [{ field: 'cost', before: '$5.000', after: '$6.000' }],
          }),
          row('a-2', {
            area: 'SHIPPING',
            action: 'FREE_SHIPPING_THRESHOLD_CHANGED',
            subject: { type: 'SHIPPING', id: null, label: null },
            changes: [{ field: 'threshold', before: null, after: '$50.000' }],
          }),
          row('a-3', {
            area: 'ACCOUNT',
            action: 'ADMIN_SIGNED_IN',
            subject: { type: 'ADMINISTRATOR', id: 'u-1', label: null },
            changes: [],
          }),
        ],
        hasMore: false,
      }),
    });
    renderRoute('/admin/actividad');

    expect(await screen.findByRole('link', { name: 'Santa Fe' })).toHaveAttribute('href', '/admin/envios');
    expect(screen.getByText('Costo de envío: $5.000 → $6.000')).toBeInTheDocument();
    expect(
      card(messages.actions.FREE_SHIPPING_THRESHOLD_CHANGED).getByRole('link', { name: messages.subjects.SHIPPING }),
    ).toHaveAttribute('href', '/admin/envios');
    expect(screen.getByText('Envío gratis desde: — → $50.000')).toBeInTheDocument();
    expect(card(messages.actions.ADMIN_SIGNED_IN).queryByRole('link')).not.toBeInTheDocument();
  });

  it('given entries about the banner and the category order, when listed, then they link to their sections', async () => {
    stubApi({
      'GET /api/admin/auth/me': signedIn,
      [LIST]: answer(200, {
        items: [
          row('a-1', {
            area: 'CONTENT',
            action: 'HOME_BANNER_PUBLISHED',
            subject: { type: 'HOME_BANNER', id: null, label: null },
            changes: [],
          }),
          row('a-2', {
            action: 'CATEGORIES_REORDERED',
            subject: { type: 'CATEGORY', id: null, label: null },
            changes: [{ field: 'order', before: 'Verano, Invierno', after: 'Invierno, Verano' }],
          }),
        ],
        hasMore: false,
      }),
    });
    renderRoute('/admin/actividad');

    expect(await screen.findByRole('link', { name: messages.subjects.HOME_BANNER })).toHaveAttribute(
      'href',
      '/admin/portada',
    );
    expect(
      card(messages.actions.CATEGORIES_REORDERED).getByRole('link', { name: messages.subjects.CATEGORY }),
    ).toHaveAttribute('href', '/admin/categorias');
    expect(screen.getByText('Orden: Verano, Invierno → Invierno, Verano')).toBeInTheDocument();
  });

  it('given a change of the store settings, when listed, then it links to "Datos de la tienda" with each field named (UC-36)', async () => {
    stubApi({
      'GET /api/admin/auth/me': signedIn,
      [LIST]: answer(200, {
        items: [
          row('a-1', {
            area: 'SETTINGS',
            action: 'STORE_SETTINGS_CHANGED',
            subject: { type: 'STORE_SETTINGS', id: null, label: null },
            changes: [
              { field: 'announcement', before: null, after: 'Envío gratis a todo Santa Fe' },
              { field: 'lowStockThreshold', before: '3', after: '5' },
            ],
          }),
        ],
        hasMore: false,
      }),
    });
    renderRoute('/admin/actividad');

    expect(await screen.findByRole('link', { name: messages.subjects.STORE_SETTINGS })).toHaveAttribute(
      'href',
      '/admin/datos-de-la-tienda',
    );
    expect(screen.getByText('Anuncio: — → Envío gratis a todo Santa Fe')).toBeInTheDocument();
    expect(screen.getByText('Umbral de stock bajo: 3 → 5')).toBeInTheDocument();
  });

  it('given more than one page, when Ver más is pressed, then the next page is asked for and added', async () => {
    const api = stubApi({
      'GET /api/admin/auth/me': signedIn,
      [LIST]: [
        answer(200, { items: [row('a-1')], hasMore: true }),
        answer(200, { items: [row('a-2', { action: 'STOCK_ADJUSTED', area: 'STOCK' })], hasMore: false }),
      ],
    });
    renderRoute('/admin/actividad');
    await screen.findByText(messages.actions.VARIANT_UPDATED);

    await userEvent.click(screen.getByRole('button', { name: esAdmin.showMore }));

    expect(await screen.findByText(messages.actions.STOCK_ADJUSTED)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: esAdmin.showMore })).not.toBeInTheDocument();
    expect(api.callsTo(LIST).map((call) => call.options.params?.query)).toEqual([{ page: 0 }, { page: 1 }]);
  });

  it('given the list, when filtered by area and dates, then they are asked for and kept in the address', async () => {
    const api = stubApi({
      'GET /api/admin/auth/me': signedIn,
      [LIST]: answer(200, { items: [row('a-1')], hasMore: false }),
    });
    const { router } = renderRoute('/admin/actividad');
    await screen.findByText(messages.actions.VARIANT_UPDATED);

    await userEvent.selectOptions(screen.getByLabelText(messages.area), messages.areas.STOCK);
    fireEvent.change(screen.getByLabelText(messages.from), { target: { value: '2026-10-01' } });
    fireEvent.change(screen.getByLabelText(messages.to), { target: { value: '2026-10-15' } });

    await vi.waitFor(() => {
      expect(api.callsTo(LIST).at(-1)?.options.params?.query).toEqual({
        page: 0,
        area: 'STOCK',
        from: '2026-10-01',
        to: '2026-10-15',
      });
    });
    expect(router.state.location.search).toBe('?seccion=STOCK&desde=2026-10-01&hasta=2026-10-15');
  });

  it('given a from date after the to date, when the page opens, then it says so and asks for nothing', async () => {
    const api = stubApi({
      'GET /api/admin/auth/me': signedIn,
      [LIST]: answer(200, { items: [], hasMore: false }),
    });
    renderRoute('/admin/actividad?desde=2026-10-15&hasta=2026-10-01');

    // The error is the date's own description, so a screen reader reads it with the field (T-E8-14).
    const from = await screen.findByLabelText(messages.from);
    expect(from).toHaveAccessibleDescription(messages.invalidPeriod);
    expect(from).toHaveAttribute('aria-invalid', 'true');
    expect(api.callsTo(LIST)).toHaveLength(0);
  });

  it('given no entries, when the page opens with and without filters, then it says so for each', async () => {
    stubApi({ 'GET /api/admin/auth/me': signedIn, [LIST]: answer(200, { items: [], hasMore: false }) });
    renderRoute('/admin/actividad');
    expect(await screen.findByText(messages.empty)).toBeInTheDocument();
  });

  it('given no entries in an area, when filtered, then it says there are none with these filters', async () => {
    stubApi({ 'GET /api/admin/auth/me': signedIn, [LIST]: answer(200, { items: [], hasMore: false }) });
    renderRoute('/admin/actividad?seccion=CONTENT');

    expect(await screen.findByText(messages.emptyFiltered)).toBeInTheDocument();
    expect(screen.getByLabelText(messages.area)).toHaveValue('CONTENT');
  });

  it('given the list fails, when Reintentar is pressed, then it is asked for again', async () => {
    const api = stubApi({
      'GET /api/admin/auth/me': signedIn,
      [LIST]: [answer(500, {}), answer(200, { items: [row('a-1')], hasMore: false })],
    });
    renderRoute('/admin/actividad');

    await userEvent.click(await screen.findByRole('button', { name: esAdmin.retry }));

    expect(await screen.findByText(messages.actions.VARIANT_UPDATED)).toBeInTheDocument();
    expect(api.callsTo(LIST)).toHaveLength(2);
  });
});
