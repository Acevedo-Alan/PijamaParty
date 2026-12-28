import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api/client.ts';
import { es } from '../../i18n/es.ts';
import { answer, NO_CART, withHeader } from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';
import { setStoreContact } from '../../test/storeContact.ts';
import { keepTrackingToken } from '../checkout/trackingTokenStore.ts';
import { partOfDay } from './WelcomeCard.tsx';
import homeCss from './accountHome.css?raw';

const summary = es.account.summary;
const orders = es.account.orders;
const ANA = { id: '00000000-0000-0000-0000-000000000001', email: 'ana@example.com', name: 'Ana Pérez', phone: null };
const ID = '00000000-0000-0000-0000-00000000a001';
const TOKEN = 'a'.repeat(43);

function item(sku: string, productName: string, quantity = 1) {
  return { sku, productName, size: 'M', color: 'Rosa', quantity, unitPriceCents: 100, lineTotalCents: 100 * quantity };
}

const ADDRESS = {
  street: 'San Martín',
  number: '1234',
  floor: null,
  apartment: null,
  city: 'Santa Fe',
  province: 'SANTA_FE',
  postalCode: 'S3000ABC',
};
const AMOUNTS = { subtotalCents: 100, discountCents: 0, couponCode: null, shippingCents: 0, totalCents: 100 };

interface Answers {
  /** Null without any order. */
  status: string | null;
  items?: unknown[];
  /** What the tracking link of the order placed in this tab answers. */
  tracked?: Record<string, unknown>;
}

function stub({ status, items = [item('A', 'Pijama Luna', 2)], tracked = {} }: Answers) {
  const base = { id: ID, number: 1001, createdAt: '2026-10-14T15:00:00Z', status, totalCents: 100 };
  return vi.spyOn(api, 'GET').mockImplementation(
    withHeader((path) => {
      switch (path) {
        case '/api/account/orders':
          return Promise.resolve(answer(200, { orders: status === null ? [] : [base], hasMore: false }));
        case '/api/account/orders/{id}':
          return Promise.resolve(
            answer(200, {
              ...base,
              ...AMOUNTS,
              items,
              address: ADDRESS,
              shipmentTrackingNumber: null,
              paymentProvider: 'MERCADOPAGO',
            }),
          );
        case '/api/orders/{token}':
          return Promise.resolve(
            answer(200, {
              number: 1001,
              status: 'AWAITING_PAYMENT',
              createdAt: '2026-10-14T15:00:00Z',
              buyerFirstName: 'Ana',
              items,
              ...AMOUNTS,
              city: 'Santa Fe',
              province: 'SANTA_FE',
              reservationExpiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
              shipmentTrackingNumber: null,
              canRetryPayment: true,
              ...tracked,
            }),
          );
        case '/api/account/addresses':
          return Promise.resolve(answer(200, []));
        default:
          return Promise.resolve(NO_CART);
      }
    }, answer(200, ANA)),
  );
}

const lastOrder = async () => within(await screen.findByRole('region', { name: summary.lastOrder }));
const PAY = `${orders.pay} · Pedido #1001`;
const REBUILD = `${orders.rebuild} · Pedido #1001`;

describe('the last order and the welcome (T-E7-150)', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    sessionStorage.clear();
  });

  it('given the order placed in this tab with its reservation on, when the summary opens, then "Completar pago" leads to it without its token, with the time left', async () => {
    keepTrackingToken(TOKEN);
    stub({ status: 'AWAITING_PAYMENT' });
    renderRoute('/cuenta');

    const last = await lastOrder();
    const pay = await last.findByRole('link', { name: PAY });
    expect(pay).toHaveAttribute('href', '/checkout/result');
    expect(document.body.innerHTML).not.toContain(TOKEN);
    expect(last.getByText(/^(10:00|09:5\d)$/)).toBeInTheDocument();
    expect(last.getByRole('link', { name: `${orders.viewDetail} · Pedido #1001` })).toBeInTheDocument();
    expect(screen.getByText(summary.welcome.order.AWAITING_PAYMENT(1001))).toBeInTheDocument();
  });

  it('given an order placed elsewhere, when the summary opens, then it says it is paid from the email, asks nothing else and offers no payment', async () => {
    const get = stub({ status: 'AWAITING_PAYMENT' });
    renderRoute('/cuenta');

    const last = await lastOrder();
    expect(await last.findByText(orders.payFromEmail)).toBeInTheDocument();
    expect(await last.findByText(`Talle M · ${es.checkout.itemQuantity(2)}`)).toBeInTheDocument();
    expect(last.queryByRole('link', { name: PAY })).not.toBeInTheDocument();
    expect((get.mock.calls as unknown[][]).map((call) => call[0])).not.toContain('/api/orders/{token}');
  });

  it('given this tab placed another order, when the summary opens, then the last one is not offered to pay', async () => {
    keepTrackingToken(TOKEN);
    const get = stub({ status: 'AWAITING_PAYMENT', tracked: { number: 999 } });
    renderRoute('/cuenta');

    const last = await lastOrder();
    await waitFor(() => {
      expect((get.mock.calls as unknown[][]).map((call) => call[0])).toContain('/api/orders/{token}');
    });
    expect(await last.findByText(orders.payFromEmail)).toBeInTheDocument();
    expect(last.queryByRole('link', { name: PAY })).not.toBeInTheDocument();
  });

  it('given the server says the reservation ended, when the summary opens, then it says so and offers to build the order again', async () => {
    keepTrackingToken(TOKEN);
    stub({ status: 'AWAITING_PAYMENT', tracked: { canRetryPayment: false, reservationExpiresAt: '2026-01-01T00:00:00Z' } });
    renderRoute('/cuenta');

    const last = await lastOrder();
    expect(await last.findByRole('button', { name: REBUILD })).toBeInTheDocument();
    expect(last.getByText(orders.overdueNote)).toBeInTheDocument();
    expect(last.getByText(es.tracking.statuses.EXPIRED)).toBeInTheDocument();
    expect(last.queryByRole('link', { name: PAY })).not.toBeInTheDocument();
    expect(screen.getByText(summary.welcome.order.EXPIRED(1001))).toBeInTheDocument();
  });

  it('given an order of five products, when it shows, then the first is named with its size and quantity, beside three photos and "+2"', async () => {
    stub({
      status: 'PAID',
      items: [item('A', 'Pijama Luna', 2), item('B', 'Bata'), item('C', 'Camisón'), item('D', 'Medias'), item('E', 'Short')],
    });
    renderRoute('/cuenta');

    const last = await lastOrder();
    expect((await last.findAllByText('Pijama Luna')).length).toBeGreaterThan(0);
    expect(last.getByText(`Talle M · ${es.checkout.itemQuantity(2)}`)).toBeInTheDocument();
    expect(last.getByText(orders.moreProducts(4))).toBeInTheDocument();
    expect(within(last.getByRole('list', { name: orders.photos })).getAllByRole('listitem')).toHaveLength(4);
    expect(last.getByText('+2')).toBeInTheDocument();
  });

  it("given the store's WhatsApp, when the summary opens, then it is one of the shortcuts", async () => {
    setStoreContact({ whatsAppNumber: '5493424000000' });
    stub({ status: null });
    renderRoute('/cuenta');

    const ways = within(await screen.findByRole('region', { name: summary.shortcuts }));
    expect(await ways.findByRole('link', { name: summary.whatsApp })).toHaveAttribute('href', 'https://wa.me/5493424000000');
  });

  it('given no orders, when the summary opens, then the chibi sleeps and the welcome says so', async () => {
    stub({ status: null });
    renderRoute('/cuenta');

    expect(await screen.findByText(summary.welcome.noOrders)).toBeInTheDocument();
    expect(document.querySelector('.account-welcome-chibi')).toHaveAttribute('data-mood', 'asleep');
  });

  it.each([
    [5, 'night'],
    [6, 'morning'],
    [13, 'afternoon'],
    [19, 'afternoon'],
    [20, 'night'],
  ])('given %i hours, when the part of the day is asked, then it is %s', (hour, part) => {
    expect(partOfDay(hour)).toBe(part);
  });

  it.each([
    [22, summary.welcome.greeting.night('Ana'), '.account-welcome-moon'],
    [9, summary.welcome.greeting.morning('Ana'), '.account-welcome-sun'],
  ])('given %i hours, when the summary opens, then its greeting and sky are of that hour', async (hour, greeting, drawn) => {
    vi.spyOn(Date.prototype, 'getHours').mockReturnValue(hour);
    stub({ status: 'SHIPPED' });
    renderRoute('/cuenta');

    expect(await screen.findByRole('heading', { level: 1, name: greeting })).toBeInTheDocument();
    expect(document.querySelector(drawn)).not.toBeNull();
    expect(await screen.findByText(summary.welcome.order.SHIPPED(1001))).toBeInTheDocument();
  });

  it('given a delivered order, when its timeline shows, then the thread is stitches and the steps say the real status in text', async () => {
    stub({ status: 'DELIVERED' });
    renderRoute('/cuenta');

    const last = await lastOrder();
    const steps = within(await last.findByRole('list', { name: es.tracking.paid.progress })).getAllByRole('listitem');
    expect(steps[3]).toHaveAttribute('aria-current', 'step');
    expect(steps[3]).toHaveTextContent(orders.steps.DELIVERED);
    expect(steps[0]).toHaveTextContent(orders.stepDone);
    expect(last.getByText(orders.now.DELIVERED)).toBeInTheDocument();
    expect(homeCss).toMatch(/\.order-timeline li \+ li::before \{[^}]*border-top: 2px dashed/);
  });
});
