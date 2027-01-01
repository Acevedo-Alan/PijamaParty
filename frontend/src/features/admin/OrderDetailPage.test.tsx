import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { components } from '../../api/schema.d.ts';
import { es } from '../../i18n/es.ts';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { formatDateTime } from '../../i18n/formatDate.ts';
import { problem, signedIn, stubApi } from '../../test/adminApi.ts';
import { answer } from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';

type OrderBody = components['schemas']['AdminOrderResponse'];

const messages = esAdmin.orderDetail;
const DETAIL = 'GET /api/admin/orders/{id}';
const CHANGE = 'POST /api/admin/orders/{id}/status';

function order(overrides: Partial<OrderBody> = {}): OrderBody {
  return {
    id: 'o-1',
    number: 1001,
    status: 'PAID',
    nextStatuses: ['PREPARING', 'CANCELLED'],
    createdAt: '2026-10-13T18:00:00Z',
    updatedAt: '2026-10-13T18:05:00Z',
    deliveredAt: null,
    buyer: { firstName: 'Ana', lastName: 'Pérez', email: 'ana@example.com', phone: '3425551234', nationalId: '12345678' },
    address: {
      street: 'San Martín',
      number: '1234',
      floor: '3',
      apartment: 'B',
      city: 'Santa Fe',
      province: 'SANTA_FE',
      postalCode: 'S3000ABC',
    },
    lines: [
      {
        productName: 'Pijama Luna',
        size: 'M',
        color: 'Rosa',
        quantity: 2,
        unitPriceCents: 2_000_000,
        amountCents: 4_000_000,
      },
    ],
    subtotalCents: 4_000_000,
    discountCents: 0,
    couponCode: null,
    shippingCents: 450_000,
    totalCents: 4_450_000,
    paymentProvider: 'MERCADOPAGO',
    shipmentTrackingNumber: null,
    alerts: [],
    ...overrides,
  };
}

async function openOrder() {
  renderRoute('/admin/pedidos/o-1');
  await screen.findByRole('heading', { level: 1, name: messages.title(1001) });
}

/** The order's own card: its number, its actions and its history. */
function actions() {
  return within(screen.getByRole('region', { name: messages.title(1001) }));
}

/** Where it goes, with its tracking number. */
function shipment() {
  return within(screen.getByRole('region', { name: messages.address }));
}

/** Opens the "⋯" and presses "Cancelar pedido". */
async function chooseCancel() {
  await userEvent.click(actions().getByRole('button', { name: messages.more }));
  await userEvent.click(screen.getByRole('menuitem', { name: messages.actions.CANCELLED }));
}

const STOCK = 'GET /api/admin/catalog/stock';
const ACTIVITY = 'GET /api/admin/activity';

/** The photos and the dates are reads of their own; without either the order shows the same (T-E8-46). */
function stub(routes: Parameters<typeof stubApi>[0]) {
  return stubApi({ 'GET /api/admin/auth/me': signedIn, [STOCK]: answer(500), [ACTIVITY]: answer(500), ...routes });
}

describe('order detail (UC-18)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given an order, when opened, then it shows the buyer, the address, the lines and the amounts', async () => {
    stub({ [DETAIL]: answer(200, order()) });

    await openOrder();

    expect(screen.getByText(messages.nationalId('12345678'))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '3425551234' })).toHaveAttribute('href', 'tel:3425551234');
    expect(screen.getByText(/San Martín 1234, Piso 3, depto\. B/)).toBeInTheDocument();
    expect(screen.getByText('Pijama Luna')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(actions().getByRole('button', { name: messages.actions.PREPARING })).toBeInTheDocument();
    await userEvent.click(actions().getByRole('button', { name: messages.more }));
    expect(screen.getByRole('menuitem', { name: messages.actions.CANCELLED })).toBeInTheDocument();
  });

  it('given an order whose buyer did not get the email, when opened, then an alert shows the buyers phone', async () => {
    stub({
      [DETAIL]: answer(200, order({ alerts: ['BUYER_EMAIL_FAILED'] })),
    });

    await openOrder();

    expect(screen.getByRole('alert')).toHaveTextContent(messages.alerts.BUYER_EMAIL_FAILED('3425551234'));
  });

  it('given an order being withdrawn out of term, when opened, then an alert shows its code and the mark', async () => {
    stub({
      [DETAIL]: answer(
        200,
        order({
          withdrawal: { id: 'w-1', code: 'ARR-7K2M9QXZ', outOfTerm: true, requestedAt: '2026-10-14T12:00:00Z' },
          alerts: ['WITHDRAWAL_REQUESTED'],
        }),
      ),
    });

    await openOrder();

    expect(screen.getByRole('alert')).toHaveTextContent(messages.alerts.WITHDRAWAL_REQUESTED('ARR-7K2M9QXZ', true));
    expect(screen.getByRole('alert')).toHaveTextContent(/fuera de término/);
  });

  it('given an order whose buyers email bounced, when opened, then an alert shows the buyers phone', async () => {
    stub({
      [DETAIL]: answer(200, order({ alerts: ['BUYER_EMAIL_BOUNCED'] })),
    });

    await openOrder();

    expect(screen.getByRole('alert')).toHaveTextContent(messages.alerts.BUYER_EMAIL_BOUNCED('3425551234'));
  });

  it('given rejected, approved and disputed payments, when opened, then each shows its date, time and reason (T-E3-40)', async () => {
    const at = '2026-12-30T21:07:00Z';
    stub({
      [DETAIL]: answer(200, order({
        payments: [
          { provider: 'MERCADOPAGO', status: 'REJECTED', rejection: null, amountCents: null, at: '2026-12-30T21:05:00Z' },
          { provider: 'MERCADOPAGO', status: 'REJECTED', rejection: 'HIGH_RISK', amountCents: 4_450_000, at },
          { provider: 'MERCADOPAGO', status: 'APPROVED', rejection: null, amountCents: 4_450_000, at: '2026-12-30T21:12:00Z' },
        ],
      })),
    });
    await openOrder();

    const attempts = within(screen.getByRole('region', { name: messages.payments.title })).getAllByRole('listitem');
    expect(attempts).toHaveLength(3);
    expect(attempts[0]).toHaveTextContent(messages.payments.unknownReason);
    expect(attempts[1]).toHaveTextContent(messages.payments.statuses.REJECTED);
    expect(attempts[1]).toHaveTextContent(messages.payments.rejections.HIGH_RISK);
    expect(attempts[1]).toHaveTextContent(formatDateTime(new Date(at)));
    expect(attempts[2]).toHaveTextContent(messages.payments.statuses.APPROVED);
  });

  it('given an order nobody tried to pay, when opened, then it has no list of attempts', async () => {
    stub({ [DETAIL]: answer(200, order({})) });
    await openOrder();

    expect(screen.queryByRole('region', { name: messages.payments.title })).not.toBeInTheDocument();
  });

  it.each(['CHARGED_BACK', 'DUPLICATE_PAYMENT', 'AMOUNT_MISMATCH', 'PAYMENT_REFUNDED', 'PAYMENT_PARTIALLY_REFUNDED'] as const)(
    'given the alert %s, when the order is opened, then it says what to do and the order can still move on (T-E3-42)',
    async (alert) => {
      stub({ [DETAIL]: answer(200, order({ alerts: [alert] })) });
      await openOrder();

      expect(screen.getByRole('alert')).toHaveTextContent(messages.alerts[alert]);
      expect(actions().getByRole('button', { name: messages.actions.PREPARING })).toBeEnabled();
    },
  );

  it('given an order paid after it expired, when opened, then it alerts to refund it and offers no change', async () => {
    stub({
      [DETAIL]: answer(200, order({ status: 'EXPIRED', nextStatuses: [], alerts: ['PAID_AFTER_CLOSING'] })),
    });

    await openOrder();

    expect(screen.getByRole('alert')).toHaveTextContent(messages.alerts.PAID_AFTER_CLOSING);
    // Nothing to do with it from here, not even a slip; and it was paid, so it does not say it was not.
    expect(actions().queryByRole('button')).not.toBeInTheDocument();
    expect(actions().getByText(messages.expiredOn('13 oct'))).toBeInTheDocument();
  });

  it('given a preparing order, when shipped with its tracking number, then the change is sent and shown', async () => {
    const api = stub({
      [DETAIL]: [
        answer(200, order({ status: 'PREPARING', nextStatuses: ['SHIPPED', 'CANCELLED'] })),
        answer(200, order({ status: 'SHIPPED', nextStatuses: ['DELIVERED'], shipmentTrackingNumber: 'CA123' })),
      ],
      [CHANGE]: answer(200, { status: 'SHIPPED' }),
    });
    await openOrder();

    await userEvent.click(actions().getByRole('button', { name: messages.actions.SHIPPED }));
    await userEvent.click(actions().getByRole('button', { name: messages.ship }));
    expect(actions().getByRole('alert')).toHaveTextContent(messages.problems.MISSING_TRACKING_NUMBER);
    await userEvent.type(actions().getByLabelText(messages.shipmentLabel), 'CA123');
    await userEvent.click(actions().getByRole('button', { name: messages.ship }));

    expect(await actions().findByRole('status')).toHaveTextContent(
      messages.changed(es.tracking.statuses.SHIPPED),
    );
    expect(api.callsTo(CHANGE)[0]?.options.body).toEqual({
      from: 'PREPARING',
      to: 'SHIPPED',
      shipmentTrackingNumber: 'CA123',
    });
    expect(await shipment().findByLabelText(messages.shipment)).toHaveValue('CA123');
    expect(actions().getByRole('button', { name: messages.actions.DELIVERED })).toBeInTheDocument();
  });

  it('given a paid order, when cancelled, then the administrator decides whether the stock goes back', async () => {
    const api = stub({
      [DETAIL]: [answer(200, order()), answer(200, order({ status: 'CANCELLED', nextStatuses: [] }))],
      [CHANGE]: answer(200, { status: 'CANCELLED' }),
    });
    await openOrder();

    await chooseCancel();
    await userEvent.click(actions().getByRole('button', { name: messages.confirmCancel }));
    expect(actions().getByRole('alert')).toHaveTextContent(messages.problems.RESTOCK_DECISION_REQUIRED);
    expect(api.callsTo(CHANGE)).toHaveLength(0);
    await userEvent.click(actions().getByRole('radio', { name: messages.restockYes }));
    await userEvent.click(actions().getByRole('button', { name: messages.confirmCancel }));

    await vi.waitFor(() => {
      expect(api.callsTo(CHANGE)[0]?.options.body).toEqual({ from: 'PAID', to: 'CANCELLED', restock: true });
    });
    expect(await actions().findByText(es.tracking.statuses.CANCELLED)).toBeInTheDocument();
  });

  it('given an order that changed meanwhile, when changed from the status seen, then it says so and reloads', async () => {
    const api = stub({
      [DETAIL]: [answer(200, order()), answer(200, order({ status: 'CANCELLED', nextStatuses: [] }))],
      [CHANGE]: problem(409, { problem: 'ORDER_STATUS_CHANGED', currentStatus: 'CANCELLED' }),
    });
    await openOrder();

    await userEvent.click(actions().getByRole('button', { name: messages.actions.PREPARING }));

    expect(await actions().findByRole('alert')).toHaveTextContent(messages.stale);
    expect(await actions().findByText(es.tracking.statuses.CANCELLED)).toBeInTheDocument();
    expect(api.callsTo(DETAIL)).toHaveLength(2);
  });

  it('given a shipped order, when its tracking number is corrected, then the new one is sent', async () => {
    const api = stub({
      [DETAIL]: answer(
        200,
        order({ status: 'SHIPPED', nextStatuses: ['DELIVERED'], shipmentTrackingNumber: 'CA000' }),
      ),
      'PUT /api/admin/orders/{id}/shipment-tracking-number': answer(200, { shipmentTrackingNumber: 'CA123' }),
    });
    await openOrder();

    const field = shipment().getByLabelText(messages.shipment);
    await userEvent.clear(field);
    await userEvent.type(field, 'CA123');
    await userEvent.click(shipment().getByRole('button', { name: messages.correctShipment }));

    expect(await shipment().findByText(messages.correctedShipment)).toBeInTheDocument();
    expect(api.callsTo('PUT /api/admin/orders/{id}/shipment-tracking-number')[0]?.options.body).toEqual({
      shipmentTrackingNumber: 'CA123',
    });
  });

  it('given a shipped order, when opened, then its history dates what "Actividad" recorded of it and says nothing of the day it was paid (T-E8-46)', async () => {
    const entry = (id: string, subject: string, to: string, occurredAt: string) => ({
      id, occurredAt, area: 'ORDERS', action: 'ORDER_STATUS_CHANGED', subject: { type: 'ORDER', id: subject, label: '#1001' },
      changes: [{ field: 'status', before: null, after: to }],
    });
    const api = stub({
      [DETAIL]: answer(200, order({ status: 'SHIPPED', nextStatuses: ['DELIVERED'], shipmentTrackingNumber: 'CA123', updatedAt: '2026-10-16T15:00:00Z' })),
      [ACTIVITY]: answer(200, { hasMore: false, items: [
        entry('e-1', 'o-1', 'SHIPPED', '2026-10-16T15:00:00Z'),
        entry('e-2', 'o-2', 'PREPARING', '2026-10-15T15:00:00Z'),
        entry('e-3', 'o-1', 'PREPARING', '2026-10-14T15:00:00Z'),
      ] }),
    });

    await openOrder();

    const steps = within(actions().getByRole('list', { name: messages.history })).getAllByRole('listitem');
    await vi.waitFor(() => {
      expect(steps.map((step) => step.textContent)).toEqual([
        'Creado13 oct', 'Pagado', 'Preparando14 oct', 'Enviado16 oct', `Entregado${messages.stepPending}`,
      ]);
    });
    expect(steps[3]).toHaveAttribute('aria-current', 'step');
    expect(api.callsTo(ACTIVITY)[0]?.options.params?.query).toEqual({ page: 0, area: 'ORDERS', from: '2026-10-13', to: '2026-10-16' });
  });

  it('given an expired order, when opened, then one line says when it expired without a payment, and it offers nothing (T-E8-46)', async () => {
    stub({ [DETAIL]: answer(200, order({ status: 'EXPIRED', nextStatuses: [], updatedAt: '2026-11-20T15:00:00Z' })) });

    await openOrder();

    expect(actions().getByText(messages.expiredUnpaid('13 oct'))).toBeInTheDocument();
    expect(actions().queryByRole('list')).not.toBeInTheDocument();
    expect(actions().queryByRole('button')).not.toBeInTheDocument();
  });

  it('given a line with its SKU, when opened, then its photo comes from the stock search; the buyer has WhatsApp and the address can be copied (T-E8-46)', async () => {
    const user = userEvent.setup();
    stub({
      [DETAIL]: answer(200, order({ lines: [{ sku: 'PP-1', productName: 'Pijama Luna', size: 'M', color: 'Rosa', quantity: 1, unitPriceCents: 100, amountCents: 100 }] })),
      [STOCK]: answer(200, { hasMore: false, items: [
        { variantId: 'v-1', productId: 'p-1', productName: 'Pijama Luna', size: 'M', color: 'Rosa', sku: 'PP-1', coverUrl: '/uploads/luna.webp' },
      ] }),
    });

    await openOrder();

    await vi.waitFor(() => {
      expect(document.querySelector('img[src="/uploads/luna.webp"]')).not.toBeNull();
    });
    expect(screen.getByRole('link', { name: messages.whatsApp })).toHaveAttribute(
      'href', `https://wa.me/5493425551234?text=${encodeURIComponent(messages.whatsAppText(1001))}`,
    );
    await user.click(screen.getByRole('button', { name: messages.copyAddress }));
    expect(await navigator.clipboard.readText()).toBe('Ana Pérez\nSan Martín 1234, Piso 3, depto. B\nS3000ABC Santa Fe, Santa Fe');
  });

  it('given no such order, when opened, then it says so', async () => {
    stub({ [DETAIL]: problem(404, { problem: 'ORDER_NOT_FOUND' }) });
    renderRoute('/admin/pedidos/o-1');

    expect(await screen.findByText(messages.notFound)).toBeInTheDocument();
  });

  it('given an order opened from a filtered list, when its slip opens and comes back, then the back link keeps the filters', async () => {
    vi.stubGlobal('print', vi.fn());
    stub({ [DETAIL]: answer(200, order()) });
    renderRoute('/admin/pedidos/o-1', { state: { listSearch: '?estado=PAID&buscar=perez' } });

    const back = await screen.findByRole('link', { name: messages.backToList });
    expect(back).toHaveAttribute('href', '/admin/pedidos?estado=PAID&buscar=perez');
    await userEvent.click(await screen.findByRole('button', { name: messages.more }));
    await userEvent.click(screen.getByRole('menuitem', { name: esAdmin.packingSlip.print }));
    await userEvent.click(await screen.findByRole('link', { name: esAdmin.packingSlip.backToOrder }));

    expect(await screen.findByRole('link', { name: messages.backToList })).toHaveAttribute(
      'href',
      '/admin/pedidos?estado=PAID&buscar=perez',
    );
    vi.unstubAllGlobals();
  });

  it('given an order opened from its address, when shown, then the back link goes to the whole list', async () => {
    stub({ [DETAIL]: answer(200, order()) });

    await openOrder();

    expect(screen.getByRole('link', { name: messages.backToList })).toHaveAttribute('href', '/admin/pedidos');
  });
});
