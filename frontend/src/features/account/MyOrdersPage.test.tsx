import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api/client.ts';
import { es } from '../../i18n/es.ts';
import { answer, NO_CART, withHeader } from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';
import { setStoreContact } from '../../test/storeContact.ts';
import { CORREO_TRACKING_URL } from './myOrdersApi.ts';

const messages = es.account.orders;
const ANA = { id: '00000000-0000-0000-0000-000000000001', email: 'ana@example.com', name: 'Ana Pérez' };
const FIRST = '00000000-0000-0000-0000-00000000a001';
const SECOND = '00000000-0000-0000-0000-00000000a002';

function summary(id: string, number: number, createdAt: string, status: string, totalCents: number) {
  return { id, number, createdAt, status, totalCents };
}

function detail(overrides: Record<string, unknown> = {}) {
  return {
    id: SECOND,
    number: 1002,
    status: 'SHIPPED',
    createdAt: '2026-10-14T15:00:00Z',
    items: [
      {
        sku: 'PL-M-ROSA',
        productName: 'Pijama Luna',
        size: 'M',
        color: 'Rosa',
        quantity: 2,
        unitPriceCents: 2_000_000,
        lineTotalCents: 4_000_000,
      },
    ],
    subtotalCents: 4_000_000,
    discountCents: 400_000,
    couponCode: 'VERANO10',
    shippingCents: 450_000,
    totalCents: 4_050_000,
    address: {
      street: 'San Martín',
      number: '1234',
      floor: '3',
      apartment: 'B',
      city: 'Santa Fe',
      province: 'SANTA_FE',
      postalCode: 'S3000ABC',
    },
    shipmentTrackingNumber: 'CA123456789AR',
    paymentProvider: 'MERCADOPAGO',
    ...overrides,
  };
}

type Init = { params?: { path?: { id?: string }; query?: { page?: number } } } | undefined;

/** The customer is signed in; `orders` answers GET /api/account/orders and `order` the detail. */
function stubOrders(orders: (page: number) => unknown, order: (id: string) => unknown = () => answer(404)) {
  return vi.spyOn(api, 'GET').mockImplementation(
    withHeader((path, init?: Init) => {
      if (path === '/api/account/orders') {
        return Promise.resolve(orders(init?.params?.query?.page ?? 0));
      }
      if (path === '/api/account/orders/{id}') {
        return Promise.resolve(order(init?.params?.path?.id ?? ''));
      }
      return Promise.resolve(NO_CART);
    }, answer(200, ANA)),
  );
}

describe('my orders (UC-22, T-E4-07)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given a visitor who is not signed in, when it opens my orders, then it is sent to sign in', async () => {
    vi.spyOn(api, 'GET').mockImplementation(withHeader(() => Promise.resolve(NO_CART)));
    const { router } = renderRoute('/cuenta/pedidos');

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/cuenta/ingresar');
    });
  });

  it('given a customer with two orders, when it follows the header link, then it sees both newest first with status and total', async () => {
    stubOrders(() =>
      answer(200, {
        orders: [
          summary(SECOND, 1002, '2026-10-14T15:00:00Z', 'SHIPPED', 4_050_000),
          summary(FIRST, 1001, '2026-10-13T15:00:00Z', 'AWAITING_PAYMENT', 2_450_000),
        ],
        hasMore: false,
      }),
    );
    const { router } = renderRoute('/');

    await userEvent.click(await screen.findByRole('button', { name: es.account.menu }));
    await userEvent.click(await screen.findByRole('link', { name: es.account.area.orders }));

    expect(router.state.location.pathname).toBe('/cuenta/pedidos');
    const items = await within(screen.getByRole('main')).findAllByRole('article');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Pedido #1002');
    expect(items[0]).toHaveTextContent(es.tracking.statuses.SHIPPED);
    expect(items[0]).toHaveTextContent('$ 40.500');
    expect(items[0]).toHaveTextContent('14/10/2026');
    expect(items[1]).toHaveTextContent('Pedido #1001');
    expect(items[1]).toHaveTextContent(es.tracking.statuses.AWAITING_PAYMENT);
    expect(screen.queryByRole('button', { name: messages.more })).not.toBeInTheDocument();
  });

  it('given more orders than a page, when the customer taps "Ver más", then the next page is added', async () => {
    const get = stubOrders((page) =>
      page === 0
        ? answer(200, { orders: [summary(SECOND, 1002, '2026-10-14T15:00:00Z', 'PAID', 100)], hasMore: true })
        : answer(200, { orders: [summary(FIRST, 1001, '2026-10-13T15:00:00Z', 'PAID', 100)], hasMore: false }),
    );
    renderRoute('/cuenta/pedidos');

    await userEvent.click(await screen.findByRole('button', { name: messages.more }));

    await waitFor(() => {
      expect(within(screen.getByRole('main')).getAllByRole('article')).toHaveLength(2);
    });
    expect(within(screen.getByRole('main')).getAllByRole('article')[1]).toHaveTextContent('Pedido #1001');
    expect(screen.queryByRole('button', { name: messages.more })).not.toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('/api/account/orders', expect.objectContaining({ params: { query: { page: 1 } } }));
  });

  it('given a customer without orders, when it opens my orders, then it is invited to the store', async () => {
    stubOrders(() => answer(200, { orders: [], hasMore: false }));
    renderRoute('/cuenta/pedidos');

    expect(await screen.findByText(messages.empty)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: messages.goShopping })).toHaveAttribute('href', '/');
  });

  it('given a customer without orders, when it opens my orders, then the chibi holds an empty bag above the text, hidden from screen readers (T-E7-49)', async () => {
    stubOrders(() => answer(200, { orders: [], hasMore: false }));
    renderRoute('/cuenta/pedidos');

    const chibi = (await screen.findByText(messages.empty)).previousElementSibling;
    expect(chibi).toHaveClass('chibi');
    expect(chibi).toHaveAttribute('aria-hidden', 'true');
    expect(chibi).toHaveAttribute('data-mood', 'idle');
    expect(chibi).toHaveAttribute('data-pose', 'orders');
    expect(chibi?.querySelector('.chibi-bag')).not.toBeNull();
  });

  it('given a shipped order, when the customer opens it, then it sees items, address, status, tracking number and a link to Correo Argentino', async () => {
    stubOrders(
      () => answer(200, { orders: [summary(SECOND, 1002, '2026-10-14T15:00:00Z', 'SHIPPED', 4_050_000)], hasMore: false }),
      (id) => (id === SECOND ? answer(200, detail()) : answer(404)),
    );
    const user = userEvent.setup();
    const { router } = renderRoute('/cuenta/pedidos');

    await user.click(await screen.findByRole('link', { name: `${messages.viewDetail} · Pedido #1002` }));

    expect(router.state.location.pathname).toBe(`/cuenta/pedidos/${SECOND}`);
    expect(await screen.findByRole('heading', { name: 'Pedido #1002' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: messages.stateTitle })).toHaveTextContent(es.tracking.statuses.SHIPPED);
    const items = screen.getByRole('region', { name: messages.items });
    expect(within(items).getByText('Pijama Luna')).toBeInTheDocument();
    const address = screen.getByRole('region', { name: messages.summary });
    expect(within(address).getByText(es.tracking.discountWith('VERANO10'))).toBeInTheDocument();
    expect(within(address).getByText('$ 40.500')).toBeInTheDocument();
    expect(address).toHaveTextContent('San Martín 1234, piso 3, depto. B');
    expect(address).toHaveTextContent('Santa Fe, Santa Fe (S3000ABC)');
    const shipment = screen.getByRole('region', { name: messages.shipment });
    expect(shipment).toHaveTextContent('CA123456789AR');
    const correo = within(shipment).getByRole('link', { name: messages.trackAtCorreo });
    expect(correo).toHaveAttribute('href', CORREO_TRACKING_URL);
    expect(correo).toHaveAttribute('target', '_blank');
    expect(correo).toHaveAttribute('rel', 'noopener noreferrer');

    await user.click(within(shipment).getByRole('button', { name: messages.copy }));

    expect(await navigator.clipboard.readText()).toBe('CA123456789AR');
    expect(within(shipment).getByRole('button', { name: messages.copied })).toBeInTheDocument();
  });

  it('given an item whose product has a photo, when the customer opens the order, then the item shows its thumbnail', async () => {
    const photo = { placeholder: 'data:image/webp;base64,UklGRg==', files: [{ width: 400, url: '/uploads/luna-rosa-400.webp' }] };
    const [item] = detail().items;
    stubOrders(
      () => answer(200, { orders: [], hasMore: false }),
      () => answer(200, detail({ items: [{ ...item, image: photo }] })),
    );
    renderRoute(`/cuenta/pedidos/${SECOND}`);

    const items = await screen.findByRole('region', { name: messages.items });
    expect(within(items).getByRole('img', { name: es.cart.photoAlt('Pijama Luna', 'Rosa') })).toHaveAttribute(
      'src',
      '/uploads/luna-rosa-400.webp',
    );
  });

  it('given an item whose product has no photo, when the customer opens the order, then the item shows the placeholder', async () => {
    stubOrders(
      () => answer(200, { orders: [], hasMore: false }),
      () => answer(200, detail()),
    );
    renderRoute(`/cuenta/pedidos/${SECOND}`);

    const name = await screen.findByText('Pijama Luna');
    expect(name.closest('li')?.querySelector('.ph.tracking-item-photo')).not.toBeNull();
  });

  it('given a paid order not yet shipped, when the customer opens it, then it says the tracking number is to come', async () => {
    stubOrders(
      () => answer(200, { orders: [], hasMore: false }),
      () => answer(200, detail({ status: 'PAID', shipmentTrackingNumber: null })),
    );
    renderRoute(`/cuenta/pedidos/${SECOND}`);

    expect(await screen.findByText(messages.noShipmentYet)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: messages.trackAtCorreo })).not.toBeInTheDocument();
  });

  it('given a shipped order and a delivered one, when "Mis pedidos" opens, then the first card shows 3 of 4 steps and the way to Correo Argentino, the second 4 of 4, with "Entregado" only in its badge and its last step (T-E7-64, T-E7-127, T-E7-143)', async () => {
    stubOrders(() =>
      answer(200, {
        orders: [
          summary(SECOND, 1002, '2026-10-14T15:00:00Z', 'SHIPPED', 100),
          summary(FIRST, 1001, '2026-10-13T15:00:00Z', 'DELIVERED', 100),
        ],
        hasMore: false,
      }),
    );
    renderRoute('/cuenta/pedidos');

    const [shipped, delivered] = await within(screen.getByRole('main')).findAllByRole('article');
    if (shipped === undefined || delivered === undefined) {
      throw new Error('Two cards expected');
    }
    const shippedSteps = within(within(shipped).getByRole('list', { name: es.tracking.paid.progress })).getAllByRole(
      'listitem',
    );
    expect(shippedSteps.filter((step) => step.classList.contains('is-reached'))).toHaveLength(3);
    expect(shippedSteps[2]).toHaveAttribute('aria-current', 'step');
    expect(shipped).toHaveTextContent(messages.now.SHIPPED);
    expect(within(shipped).getByRole('link', { name: `${messages.trackAtCorreo} · Pedido #1002` })).toHaveAttribute(
      'href',
      CORREO_TRACKING_URL,
    );
    expect(shippedSteps.map((step) => step.textContent)).toEqual([
      `Pago aprobado (${messages.stepDone})`,
      `Preparando (${messages.stepDone})`,
      'Enviado',
      'Entregado',
    ]);
    const deliveredSteps = within(delivered).getAllByRole('listitem');
    expect(deliveredSteps.filter((step) => step.classList.contains('is-reached'))).toHaveLength(4);
    expect(delivered).toHaveTextContent(messages.now.DELIVERED);
    expect(within(delivered).queryByRole('link', { name: new RegExp(messages.trackAtCorreo) })).not.toBeInTheDocument();
  });

  it('given a shipped order with five products, when its card shows, then it has three lazy photos, how many more, and its tracking number, all from its own detail (T-E7-127)', async () => {
    const image = { placeholder: 'data:image/webp;base64,UklGRg==', files: [{ width: 400, url: '/uploads/luna-rosa-400.webp' }] };
    const [item] = detail().items;
    const items = Array.from({ length: 5 }, (_, i) => ({ ...item, sku: `SKU-${String(i)}`, image }));
    const get = stubOrders(
      () => answer(200, { orders: [summary(SECOND, 1002, '2026-10-14T15:00:00Z', 'SHIPPED', 100)], hasMore: false }),
      () => answer(200, detail({ items })),
    );
    renderRoute('/cuenta/pedidos');

    const photos = await screen.findByRole('list', { name: messages.photos });
    const pictures = within(photos).getAllByRole('img', { name: es.cart.photoAlt('Pijama Luna', 'Rosa') });
    expect(pictures).toHaveLength(3);
    expect(pictures[0]).toHaveAttribute('loading', 'lazy');
    expect(pictures[0]).toHaveAttribute('width', '56');
    expect(photos).toHaveTextContent(messages.morePhotos(2));
    // Five products of 2 units each (T-E7-147).
    expect(screen.getByRole('article')).toHaveTextContent(`14/10/2026 · ${messages.garments(10)}`);
    expect(screen.getByText('CA123456789AR')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: messages.copy })).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith(
      '/api/account/orders/{id}',
      expect.objectContaining({ params: { path: { id: SECOND } } }),
    );
  });

  it('given an order whose detail cannot be read, when its card shows, then it stays without photos nor number (T-E7-127)', async () => {
    stubOrders(() =>
      answer(200, { orders: [summary(SECOND, 1002, '2026-10-14T15:00:00Z', 'SHIPPED', 100)], hasMore: false }),
    );
    renderRoute('/cuenta/pedidos');

    const card = await within(await screen.findByRole('main')).findByRole('article');
    await waitFor(() => {
      expect(card.querySelector('.order-photos')).toBeNull();
    });
    expect(card).not.toHaveTextContent(messages.trackingNumber);
    expect(within(card).getByRole('link', { name: `${messages.viewDetail} · Pedido #1002` })).toBeInTheDocument();
  });

  it.each([
    ['PAID', 'Pago aprobado', 1],
    ['PREPARING', 'Preparando', 2],
    ['SHIPPED', 'Enviado', 3],
    ['DELIVERED', 'Entregado', 4],
  ])('given a %s order, when its card shows, then its timeline is at "%s" (T-E7-127)', async (status, name, reached) => {
    stubOrders(() =>
      answer(200, { orders: [summary(FIRST, 1001, '2026-10-13T15:00:00Z', status, 100)], hasMore: false }),
    );
    renderRoute('/cuenta/pedidos');

    const steps = within(await screen.findByRole('list', { name: es.tracking.paid.progress })).getAllByRole('listitem');
    expect(steps).toHaveLength(4);
    expect(steps.filter((step) => step.classList.contains('is-reached'))).toHaveLength(reached);
    const current = steps.filter((step) => step.getAttribute('aria-current') === 'step');
    expect(current.map((step) => step.textContent)).toEqual([name]);
  });

  it.each([
    ['CANCELLED', messages.cancelledNote],
    ['EXPIRED', messages.expiredNote],
  ])('given a %s order, when its card shows, then it has no timeline and says what happened (T-E7-127)', async (status, note) => {
    stubOrders(() =>
      answer(200, { orders: [summary(FIRST, 1001, '2026-10-13T15:00:00Z', status, 100)], hasMore: false }),
    );
    renderRoute('/cuenta/pedidos');

    expect(await screen.findByText(note)).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: es.tracking.paid.progress })).not.toBeInTheDocument();
  });

  it('given an order awaiting payment, when "Mis pedidos" opens, then its card has no bar and says it is paid from the email (T-E7-64)', async () => {
    stubOrders(() =>
      answer(200, { orders: [summary(FIRST, 1001, '2026-10-13T15:00:00Z', 'AWAITING_PAYMENT', 100)], hasMore: false }),
    );
    renderRoute('/cuenta/pedidos');

    const [card] = await within(screen.getByRole('main')).findAllByRole('article');
    if (card === undefined) {
      throw new Error('A card expected');
    }
    expect(within(card).queryByRole('list')).not.toBeInTheDocument();
    expect(card).toHaveTextContent(messages.payFromEmail);
  });

  it('given an order paid with MercadoPago, when its detail opens, then it says "Pagado con Mercado Pago" (T-E7-64, T-E4-19)', async () => {
    stubOrders(
      () => answer(200, { orders: [], hasMore: false }),
      () => answer(200, detail({ status: 'DELIVERED' })),
    );
    renderRoute(`/cuenta/pedidos/${SECOND}`);

    const summary = await screen.findByRole('region', { name: messages.summary });
    expect(within(summary).getByText('Pagado con Mercado Pago')).toBeInTheDocument();
  });

  it('given an order awaiting payment, when its detail opens, then it names no one who collected it (T-E4-19)', async () => {
    stubOrders(
      () => answer(200, { orders: [], hasMore: false }),
      () => answer(200, detail({ status: 'AWAITING_PAYMENT', shipmentTrackingNumber: null })),
    );
    renderRoute(`/cuenta/pedidos/${SECOND}`);

    await screen.findByRole('region', { name: messages.items });
    expect(screen.queryByText(messages.paidWith.MERCADOPAGO)).not.toBeInTheDocument();
  });

  it('given another person\'s order, when the customer tries to open it, then it is told the order is not found', async () => {
    stubOrders(() => answer(200, { orders: [], hasMore: false }), () => answer(404, { problem: 'ORDER_NOT_FOUND' }));
    renderRoute(`/cuenta/pedidos/${FIRST}`);

    expect(await screen.findByRole('heading', { name: messages.notFoundTitle })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: messages.back })).toHaveAttribute('href', '/cuenta/pedidos');
  });
});

const [LUNA] = detail().items;
const SOL = { ...LUNA, sku: 'PS-L-AZUL', productName: 'Pijama Sol', size: 'L', color: 'Azul', quantity: 1 };

function variant(sku: string, id: string, available: number) {
  return { id, sku, size: 'M', color: 'Rosa', priceCents: 2_100_000, available };
}

/** The order's detail, and a catalog that lists these products by name, each with its variants. */
function stubShop(order: Record<string, unknown>, products: Record<string, { slug: string; variants: unknown[] }>) {
  vi.spyOn(api, 'GET').mockImplementation(
    withHeader((path, init?: { params?: { path?: { slug?: string }; query?: { q?: string } } }) => {
      switch (path) {
        case '/api/account/orders/{id}':
          return Promise.resolve(answer(200, detail(order)));
        case '/api/catalog/suggestions': {
          const name = init?.params?.query?.q ?? '';
          const found = products[name];
          // A namesake that is not the product of the order comes first: only the SKU tells them apart.
          const items = found === undefined ? [] : [{ slug: 'otro', name }, { slug: found.slug, name }];
          return Promise.resolve(answer(200, { items }));
        }
        case '/api/catalog/products/{slug}': {
          const slug = init?.params?.path?.slug ?? '';
          const [name = '', found] = Object.entries(products).find(([, each]) => each.slug === slug) ?? [];
          return Promise.resolve(
            answer(200, {
              id: slug,
              slug,
              name,
              category: { slug: 'pijamas', name: 'Pijamas' },
              season: 'ALL_SEASON',
              fromPriceCents: 1,
              variants: found?.variants ?? [variant('OTHER', 'v-other', 9)],
            }),
          );
        }
        default:
          return Promise.resolve(NO_CART);
      }
    }, answer(200, ANA)),
  );
}

const CART = { items: [], subtotalCents: 0, discountCents: 0, totalCents: 0 };

describe('an order, solved from its detail (T-E7-143)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given an item still sold, when the detail opens, then its name links to its product; one the shop no longer lists is plain text', async () => {
    stubShop({ items: [LUNA, SOL] }, { 'Pijama Luna': { slug: 'pijama-luna', variants: [variant('PL-M-ROSA', 'v1', 5)] } });
    renderRoute(`/cuenta/pedidos/${SECOND}`);

    expect(await screen.findByRole('link', { name: 'Pijama Luna' })).toHaveAttribute('href', '/producto/pijama-luna');
    expect(screen.getByText('Pijama Sol')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Pijama Sol' })).not.toBeInTheDocument();
  });

  it('given every item in stock, when "Volver a comprar" is pressed, then the page says what went to the cart and leads to it (T-E7-151)', async () => {
    stubShop({ status: 'DELIVERED' }, { 'Pijama Luna': { slug: 'pijama-luna', variants: [variant('PL-M-ROSA', 'v1', 5)] } });
    const post = vi.spyOn(api, 'POST').mockResolvedValue(answer(200, CART));
    renderRoute(`/cuenta/pedidos/${SECOND}`);

    await userEvent.click(await screen.findByRole('button', { name: messages.reorder.action }));

    const notice = (await screen.findByText(messages.reorder.someAdded)).closest('[role="status"]');
    expect(notice).toHaveFocus();
    expect(notice).toHaveTextContent(messages.reorder.went('Pijama Luna (Rosa · Talle M)', 2));
    // It was 20.000 when ordered and is 21.000 now.
    expect(notice).toHaveTextContent(/Cambió de precio: antes \$\s20\.000, ahora \$\s21\.000\./);
    expect(screen.queryByRole('dialog', { name: es.cart.title })).not.toBeInTheDocument();
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith('/api/cart/items', { body: { variantId: 'v1', quantity: 2 } });
    expect(screen.queryByText(messages.reorder.someMissing)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: messages.reorder.seeCart }));
    expect(await screen.findByRole('dialog', { name: es.cart.title })).toBeInTheDocument();
  });

  it('given one item short of stock and another without any, when "Volver a comprar" is pressed, then what there is goes and the page names the rest', async () => {
    stubShop(
      { items: [LUNA, SOL] },
      {
        'Pijama Luna': { slug: 'pijama-luna', variants: [variant('PL-M-ROSA', 'v1', 1)] },
        'Pijama Sol': { slug: 'pijama-sol', variants: [variant('PS-L-AZUL', 'v2', 0)] },
      },
    );
    const post = vi.spyOn(api, 'POST').mockResolvedValue(answer(200, CART));
    renderRoute(`/cuenta/pedidos/${SECOND}`);

    await userEvent.click(await screen.findByRole('button', { name: messages.reorder.action }));

    const notice = (await screen.findByText(messages.reorder.someAdded)).closest('[role="status"]');
    expect(notice).toHaveFocus();
    expect(notice).toHaveTextContent(messages.reorder.partly('Pijama Luna (Rosa · Talle M)', 1, 2));
    expect(notice).toHaveTextContent(messages.reorder.noStock('Pijama Sol (Azul · Talle L)'));
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith('/api/cart/items', { body: { variantId: 'v1', quantity: 1 } });
    expect(screen.getByRole('button', { name: messages.reorder.seeCart })).toBeInTheDocument();
  });

  it('given a cart that already holds the last units, when "Volver a comprar" is pressed, then nothing is added and the page says so', async () => {
    stubShop({}, { 'Pijama Luna': { slug: 'pijama-luna', variants: [variant('PL-M-ROSA', 'v1', 5)] } });
    vi.spyOn(api, 'POST').mockResolvedValue(answer(409, { available: 5 }));
    renderRoute(`/cuenta/pedidos/${SECOND}`);

    await userEvent.click(await screen.findByRole('button', { name: messages.reorder.action }));

    expect(await screen.findByText(messages.reorder.noneAdded)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: messages.reorder.seeCart })).not.toBeInTheDocument();
  });

  it('given an order awaiting payment, when its detail opens, then it offers neither buying again nor its returns', async () => {
    stubShop({ status: 'AWAITING_PAYMENT', shipmentTrackingNumber: null }, {});
    renderRoute(`/cuenta/pedidos/${SECOND}`);

    await screen.findByRole('region', { name: messages.items });
    expect(screen.queryByRole('button', { name: messages.reorder.action })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: messages.help.title })).not.toBeInTheDocument();
  });

  it("given the store's WhatsApp, when a paid order opens, then its help carries the order's number, and its returns and withdrawal are linked", async () => {
    setStoreContact({ whatsAppNumber: '5493424000000' });
    stubShop({}, {});
    renderRoute(`/cuenta/pedidos/${SECOND}`);

    const help = within(await screen.findByRole('region', { name: messages.help.title }));
    const link = await help.findByRole('link', { name: messages.help.whatsApp });
    expect(decodeURIComponent(link.getAttribute('href') ?? '')).toContain(`?text=${messages.help.message(1002)}`);
    expect(help.getByRole('link', { name: messages.help.returns })).toHaveAttribute('href', '/cambios-y-devoluciones');
    expect(help.getByRole('link', { name: messages.help.withdrawal })).toHaveAttribute('href', '/arrepentimiento');
  });

  it('given no WhatsApp, when a paid order opens, then its help has no link to it', async () => {
    stubShop({}, {});
    renderRoute(`/cuenta/pedidos/${SECOND}`);

    const help = within(await screen.findByRole('region', { name: messages.help.title }));
    expect(help.queryByRole('link', { name: messages.help.whatsApp })).not.toBeInTheDocument();
  });

  it('given a delivered order and the store\'s WhatsApp, when its detail opens, then a return is asked for with the order\'s number, beside "Volver a comprar" (T-E7-151)', async () => {
    setStoreContact({ whatsAppNumber: '5493424000000' });
    stubShop({ status: 'DELIVERED' }, {});
    renderRoute(`/cuenta/pedidos/${SECOND}`);

    const state = within(await screen.findByRole('region', { name: messages.stateTitle }));
    const request = await state.findByRole('link', { name: messages.returnRequest.action });
    expect(decodeURIComponent(request.getAttribute('href') ?? '')).toBe(
      `https://wa.me/5493424000000?text=${messages.returnRequest.message(1002)}`,
    );
    expect(state.getByRole('button', { name: messages.reorder.action })).toBeInTheDocument();
  });

  it('given a product without colors stored in capitals, when the detail opens, then it reads as in the catalog, without "Único" (T-E7-151)', async () => {
    stubShop({ items: [{ ...LUNA, productName: 'REMERA STITCH', color: 'Único', size: '10', quantity: 1 }] }, {});
    renderRoute(`/cuenta/pedidos/${SECOND}`);

    const items = await screen.findByRole('region', { name: messages.items });
    expect(within(items).getByText('Remera Stitch')).toBeInTheDocument();
    expect(within(items).getByText('Talle 10 · 1 unidad')).toBeInTheDocument();
    expect(items).not.toHaveTextContent(/único/i);
  });

  it('given a customer that moves from the list to an order, when it arrives, then the title, the focus and its data are the order\'s (T-E7-151)', async () => {
    stubOrders(
      () => answer(200, { orders: [summary(SECOND, 1002, '2026-10-14T15:00:00Z', 'PAID', 100)], hasMore: false }),
      () => answer(200, detail({ status: 'PAID', shipmentTrackingNumber: null })),
    );
    renderRoute('/cuenta/pedidos');
    await userEvent.click(await screen.findByRole('link', { name: `${messages.viewDetail} · Pedido #1002` }));

    const heading = await screen.findByRole('heading', { level: 1, name: 'Pedido #1002' });
    await waitFor(() => {
      expect(heading).toHaveFocus();
    });
    expect(document.title).toBe('Pedido #1002 · Pijama Party');
    const data = within(screen.getByRole('region', { name: messages.data.title }));
    expect(data.getByText('14/10/2026, 12:00')).toBeInTheDocument();
    expect(data.getByText('ana@example.com')).toBeInTheDocument();
    expect(data.getByRole('button', { name: messages.data.copyNumber })).toBeInTheDocument();
    // "Envío" waits for a tracking number.
    expect(screen.queryByRole('region', { name: messages.shipment })).not.toBeInTheDocument();
    const nav = within(screen.getByRole('navigation', { name: es.account.area.navigation }));
    expect(nav.getByRole('link', { name: es.account.area.summary })).not.toHaveAttribute('aria-current');
    expect(nav.getByRole('link', { name: es.account.area.orders })).toHaveAttribute('aria-current', 'page');
  });
});

describe('a closed order steps back (T-E7-147)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ['EXPIRED', messages.rebuild],
    ['CANCELLED', messages.reorder.short],
  ])('given an order %s, when its card shows, then it is quieter and offers to order it again, naming what has no stock (T-E7-150)', async (status, action) => {
    stubOrders(
      () => answer(200, { orders: [summary(SECOND, 1002, '2026-10-14T15:00:00Z', status, 100)], hasMore: false }),
      () => answer(200, detail({ status })),
    );
    renderRoute('/cuenta/pedidos');

    const again = await screen.findByRole('button', { name: `${action} · Pedido #1002` });
    expect(again.closest('article')).toHaveClass('is-closed');
    expect(screen.getByRole('link', { name: `${messages.viewDetail} · Pedido #1002` })).toBeInTheDocument();

    await userEvent.click(again);

    expect((await screen.findByText(messages.reorder.noneAdded)).closest('[role="status"]')).toHaveFocus();
  });

  it('given an order on its way, when its card shows, then it is not quieter nor offers to order it again', async () => {
    stubOrders(
      () => answer(200, { orders: [summary(SECOND, 1002, '2026-10-14T15:00:00Z', 'PAID', 100)], hasMore: false }),
      () => answer(200, detail({ status: 'PAID', shipmentTrackingNumber: null })),
    );
    renderRoute('/cuenta/pedidos');

    expect(await screen.findByText(new RegExp(messages.garments(2)))).toBeInTheDocument();
    expect(screen.getByRole('article')).not.toHaveClass('is-closed');
    expect(screen.getByText(messages.now.PAID)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: new RegExp(messages.reorder.short) })).not.toBeInTheDocument();
  });
});

describe('the filter of "Mis pedidos" (T-E7-144)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const numbers = () => within(screen.getByRole('main')).queryAllByRole('article').map((card) => card.querySelector('h2')?.textContent);

  it('given orders in every state, when a filter is chosen, then only its orders show and it is marked', async () => {
    stubOrders(() =>
      answer(200, {
        orders: [
          summary(SECOND, 1003, '2026-10-14T15:00:00Z', 'SHIPPED', 100),
          summary(FIRST, 1002, '2026-10-13T15:00:00Z', 'DELIVERED', 100),
          summary('00000000-0000-0000-0000-00000000a003', 1001, '2026-10-12T15:00:00Z', 'CANCELLED', 100),
        ],
        hasMore: false,
      }),
    );
    renderRoute('/cuenta/pedidos');

    const ongoing = await screen.findByRole('button', { name: messages.filter.ongoing });
    expect(screen.getByRole('button', { name: messages.filter.all })).toHaveAttribute('aria-pressed', 'true');
    expect(numbers()).toHaveLength(3);

    await userEvent.click(ongoing);
    expect(ongoing).toHaveAttribute('aria-pressed', 'true');
    expect(numbers()).toEqual(['Pedido #1003']);

    await userEvent.click(screen.getByRole('button', { name: messages.filter.delivered }));
    expect(numbers()).toEqual(['Pedido #1002']);
  });

  it('given expired orders, when "Mis pedidos" opens, then they are together and folded at the end, and "Vencidos" shows them (T-E7-151)', async () => {
    stubOrders(() =>
      answer(200, {
        orders: [
          summary(SECOND, 1003, '2026-10-14T15:00:00Z', 'EXPIRED', 100),
          summary(FIRST, 1002, '2026-10-13T15:00:00Z', 'DELIVERED', 100),
          summary('00000000-0000-0000-0000-00000000a003', 1001, '2026-10-12T15:00:00Z', 'EXPIRED', 100),
        ],
        hasMore: false,
      }),
    );
    renderRoute('/cuenta/pedidos');

    const group = (await screen.findByText(messages.expiredGroup(2))).closest('details');
    expect(group).not.toHaveAttribute('open');
    expect(group?.querySelectorAll('article')).toHaveLength(2);

    await userEvent.click(screen.getByRole('button', { name: messages.filter.expired }));
    expect(numbers()).toEqual(['Pedido #1003', 'Pedido #1001']);
    expect(screen.queryByText(messages.expiredGroup(2))).not.toBeInTheDocument();
  });

  it.each([
    [false, messages.filter.none.delivered],
    [true, messages.filter.none.soFar],
  ])('given no delivered order among the read ones and more to read: %s, when "Entregados" is chosen, then the page says so', async (hasMore, text) => {
    stubOrders(() =>
      answer(200, { orders: [summary(SECOND, 1003, '2026-10-14T15:00:00Z', 'SHIPPED', 100)], hasMore }),
    );
    renderRoute('/cuenta/pedidos');

    await userEvent.click(await screen.findByRole('button', { name: messages.filter.delivered }));

    expect(screen.getByText(text)).toHaveAttribute('role', 'status');
    expect(numbers()).toEqual([]);
  });
});
