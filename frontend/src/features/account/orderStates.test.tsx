import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api/client.ts';
import { es } from '../../i18n/es.ts';
import { answer, NO_CART, withHeader } from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';
import { keepTrackingToken } from '../checkout/trackingTokenStore.ts';
import { orderState, type ReservationState } from '../orders/orderState.ts';
import type { OrderStatus } from '../orders/orderTrackingApi.ts';
import { returnPathOf } from './returnPath.ts';

const { statuses } = es.tracking;
const messages = es.account.orders;
const ID = '00000000-0000-0000-0000-00000000a001';
const TOKEN = 'a'.repeat(43);

/** Every state an order can be in, as the server tells it, and the one name it must have everywhere. */
const STATES: [string, OrderStatus, ReservationState, string][] = [
  ['awaiting, reserved', 'AWAITING_PAYMENT', 'on', statuses.AWAITING_PAYMENT],
  ['awaiting, its time over', 'AWAITING_PAYMENT', 'over', statuses.EXPIRED],
  ['expired', 'EXPIRED', 'unknown', statuses.EXPIRED],
  ['paid', 'PAID', 'unknown', statuses.PAID],
  ['in preparation', 'PREPARING', 'unknown', statuses.PREPARING],
  ['shipped', 'SHIPPED', 'unknown', statuses.SHIPPED],
  ['delivered', 'DELIVERED', 'unknown', statuses.DELIVERED],
  ['cancelled', 'CANCELLED', 'unknown', statuses.CANCELLED],
];

const ITEM = {
  sku: 'A',
  productName: 'Pijama Luna',
  size: 'M',
  color: 'Rosa',
  quantity: 1,
  unitPriceCents: 100,
  lineTotalCents: 100,
};
const AMOUNTS = { subtotalCents: 100, discountCents: 0, couponCode: null, shippingCents: 0, totalCents: 100 };

/** The same order from the list, its detail and its tracking link. */
function stub(status: OrderStatus, reservation: ReservationState, listed: OrderStatus = status) {
  const base = { id: ID, number: 1001, createdAt: '2026-10-14T15:00:00Z', totalCents: 100 };
  let reads = 0;
  vi.spyOn(api, 'GET').mockImplementation(
    withHeader((path) => {
      switch (path) {
        case '/api/account/orders':
          reads += 1;
          return Promise.resolve(answer(200, { orders: [{ ...base, status: reads === 1 ? listed : status }], hasMore: false }));
        case '/api/account/orders/{id}':
          return Promise.resolve(
            answer(200, {
              ...base,
              ...AMOUNTS,
              status,
              items: [ITEM],
              address: {
                street: 'San Martín',
                number: '1234',
                floor: null,
                apartment: null,
                city: 'Santa Fe',
                province: 'SANTA_FE',
                postalCode: 'S3000ABC',
              },
              shipmentTrackingNumber: null,
              paymentProvider: 'MERCADOPAGO',
            }),
          );
        case '/api/orders/{token}':
          return Promise.resolve(
            answer(200, {
              ...base,
              ...AMOUNTS,
              status,
              buyerFirstName: 'Ana',
              items: [ITEM],
              city: 'Santa Fe',
              province: 'SANTA_FE',
              reservationExpiresAt: new Date(Date.now() + (reservation === 'on' ? 600_000 : -60_000)).toISOString(),
              shipmentTrackingNumber: null,
              canRetryPayment: reservation === 'on',
            }),
          );
        case '/api/account/addresses':
          return Promise.resolve(answer(200, []));
        default:
          return Promise.resolve(NO_CART);
      }
    }, answer(200, { id: '1', email: 'ana@example.com', name: 'Ana Pérez', phone: null })),
  );
}

const badges = () => [...document.querySelectorAll('.order-badge')].map((badge) => badge.textContent);

describe('one state for every page (T-E7-151)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  describe.each(STATES)('given an order %s', (_, status, reservation, label) => {
    it.each(['/cuenta', '/cuenta/pedidos', `/cuenta/pedidos/${ID}`])(
      'when %s opens, then it has that one state, its explanation, and no word of another',
      async (path) => {
        keepTrackingToken(TOKEN);
        stub(status, reservation);
        renderRoute(path);

        const state = orderState(status, reservation);
        await screen.findAllByText(state.explanation);
        expect(state.label).toBe(label);
        await waitFor(() => {
          expect(badges()).toEqual([label]);
        });
        const page = screen.getByRole('main');
        const expired = state.group === 'expired';
        const says = (text: string | RegExp) => within(page).queryAllByText(text).length > 0;
        expect(says(es.tracking.reservedFor)).toBe(reservation === 'on');
        expect(says(statuses.AWAITING_PAYMENT)).toBe(label === statuses.AWAITING_PAYMENT);
        expect(within(page).queryAllByRole('link', { name: new RegExp(messages.pay) }).length > 0).toBe(
          reservation === 'on',
        );
        expect(within(page).queryAllByRole('button', { name: new RegExp(messages.rebuild) }).length > 0).toBe(expired);
      },
    );

    it('when its tracking link opens, then it has the same state', async () => {
      stub(status, reservation);
      renderRoute(`/pedido/${TOKEN}`);

      await screen.findByRole('heading', { level: 1 });
      // A paid order's page is its confirmation: its progress says the state (T-E7-44).
      if (['PAID', 'PREPARING', 'SHIPPED', 'DELIVERED'].includes(status)) {
        expect(document.querySelector('[aria-current="step"]')).toHaveTextContent(label);
        expect(badges()).toEqual([]);
      } else {
        expect(badges()).toEqual([label]);
      }
    });
  });

  it('given a list read before the order expired, when its card shows, then it goes on to the new state', async () => {
    stub('EXPIRED', 'unknown', 'AWAITING_PAYMENT');
    renderRoute('/cuenta/pedidos');

    await waitFor(() => {
      expect(badges()).toEqual([statuses.EXPIRED]);
    });
  });

  it('given an expired order, when its detail opens, then the thread is cut at "Pago", marked as expired', async () => {
    stub('EXPIRED', 'unknown');
    renderRoute(`/cuenta/pedidos/${ID}`);

    const steps = within(await screen.findByRole('list', { name: es.tracking.paid.progress })).getAllByRole('listitem');
    expect(steps.map((step) => step.textContent)).toEqual([`${messages.stepPayment}${statuses.EXPIRED}`]);
    expect(steps[0]).toHaveAttribute('aria-current', 'step');
  });
});

describe('back to the page after signing in (T-E7-151)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("given a visitor who opens an order's page, when it must sign in, then the sign-in page knows the way back", async () => {
    vi.spyOn(api, 'GET').mockImplementation(withHeader(() => Promise.resolve(NO_CART)));
    const { router } = renderRoute(`/cuenta/pedidos/${ID}`);

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/cuenta/ingresar');
    });
    expect(returnPathOf(new URLSearchParams(router.state.location.search).get('volver'))).toBe(`/cuenta/pedidos/${ID}`);
  });

  it.each([
    'https://otro.example',
    '//otro.example',
    '/\\otro.example',
    '/\t/otro.example',
    '/\n\\otro.example',
    'javascript:alert(1)',
    'cuenta',
    null,
  ])('given %j as the way back, when it is read, then it is the home page', (value) => {
    expect(returnPathOf(value)).toBe('/');
  });
});
