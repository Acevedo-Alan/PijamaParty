import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { components } from '../../api/schema.d.ts';
import { es } from '../../i18n/es.ts';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { signedIn, stubApi, type RequestOptions } from '../../test/adminApi.ts';
import { answer } from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';
import type { OrderSummary } from './ordersApi.ts';
import { mergeStatusPages } from './orderViews.ts';

type Row = components['schemas']['OrderSummaryResponse'];

const messages = esAdmin.orderList;
const ORDERS = 'GET /api/admin/orders';

function row(number: number, status: NonNullable<Row['status']>, createdAt = '2026-10-13T18:00:00Z'): Row {
  return {
    id: `o-${String(number)}`,
    number,
    createdAt,
    status,
    buyerName: 'Ana Pérez',
    city: 'Rosario',
    province: 'SANTA_FE',
    totalCents: 4_450_000,
  };
}

/** The server's list: filtered by one status, 50 a page. */
function serverWith(rows: Row[], pageSize = 50) {
  return ({ params }: RequestOptions) => {
    const { status, page } = params?.query as { status?: string; page: number };
    const matching = rows.filter((order) => status === undefined || order.status === status);
    return answer(200, { items: matching.slice(page * pageSize, (page + 1) * pageSize), hasMore: matching.length > (page + 1) * pageSize });
  };
}

function open(path: string, orders: unknown) {
  const api = stubApi({
    'GET /api/admin/auth/me': signedIn,
    'GET /api/admin/dashboard/counts': answer(200, { paidOrders: 0 }),
    'GET /api/admin/orders/{id}': answer(404, {}),
    [ORDERS]: orders,
  });
  return { api, ...renderRoute(path) };
}

const numbers = () => Array.from(document.querySelectorAll('[data-list-row]')).map((link) => link.textContent.match(/#\d+/)?.[0]);
const tab = (name: string, count: number | string) => screen.findByRole('link', { name: messages.viewCount(name, String(count)) });

describe('order list (UC-18, T-E8-46)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given orders of every status, when "Pedidos" opens, then it shows the paid and preparing ones, newest first, and each tab counts its own', async () => {
    const { api } = open('/admin/pedidos', serverWith([
      row(1005, 'AWAITING_PAYMENT'), row(1004, 'PREPARING', '2026-10-14T18:00:00Z'), row(1003, 'EXPIRED'), row(1002, 'PAID', '2026-10-15T18:00:00Z'),
      row(1001, 'CANCELLED'), row(1000, 'SHIPPED'), row(999, 'PAID', '2026-10-12T18:00:00Z'),
    ]));

    const { viewNames } = messages;
    expect(await tab(viewNames.hacer, 3)).toHaveAttribute('aria-current', 'page');
    expect(document.title).toBe('Pedidos · Admin');
    expect(await tab(viewNames.enviados, 1)).toBeInTheDocument();
    expect(await tab(viewNames.pendientes, 1)).toBeInTheDocument();
    expect(await tab(viewNames.cerrados, 2)).toBeInTheDocument();
    expect(numbers()).toEqual(['#1002', '#1004', '#999']);
    const paid = within(document.querySelector('[data-list-row]') as HTMLElement);
    expect(paid.getByText(es.tracking.statuses.PAID)).toBeInTheDocument();
    expect(paid.getByText('Ana Pérez')).toBeInTheDocument();
    expect(paid.getByText(/44\.500/)).toBeInTheDocument();
    expect(paid.getByText('15/10/2026')).toBeInTheDocument();
    expect(paid.getByText('Rosario, Santa Fe')).toBeInTheDocument();
    expect(paid.getByText(es.tracking.statuses.PAID)).toHaveAttribute('data-tone', 'good');
    // The list shares the counters' reads: one request per status.
    expect(api.callsTo(ORDERS)).toHaveLength(6);
  });

  it('given a tab, when pressed, then the address keeps it and only its orders show', async () => {
    const { router } = open('/admin/pedidos', serverWith([row(1002, 'PAID'), row(1001, 'EXPIRED')]));

    await userEvent.click(await tab(messages.viewNames.cerrados, 1));

    await vi.waitFor(() => {
      expect(numbers()).toEqual(['#1001']);
    });
    expect(router.state.location.search).toBe('?vista=cerrados');
  });

  it('given more than a page of a status, when the tab counts it, then it reads "50+" and "Ver más" brings the rest in order', async () => {
    const paid = Array.from({ length: 51 }, (_, index) => row(2000 - index, 'PAID', new Date(Date.UTC(2026, 9, 20) - index * 60_000).toISOString()));
    open('/admin/pedidos', serverWith([...paid, row(100, 'PREPARING', '2026-10-01T18:00:00Z')]));

    expect(await tab(messages.viewNames.hacer, messages.atLeast(51))).toBeInTheDocument();
    // The old one being prepared waits: a paid order not read yet goes before it.
    expect(numbers()).toHaveLength(50);
    await userEvent.click(screen.getByRole('button', { name: esAdmin.showMore }));

    await vi.waitFor(() => {
      expect(numbers().slice(-2)).toEqual(['#1950', '#100']);
    });
  });

  it('given a link of the summary to one status, when it opens, then only that one shows until its chip is pressed', async () => {
    const { router } = open('/admin/pedidos?estado=PAID', serverWith([row(1002, 'PAID'), row(1001, 'PREPARING')]));
    await tab(messages.viewNames.hacer, 2);
    expect(numbers()).toEqual(['#1002']);

    await userEvent.click(screen.getByRole('button', { name: new RegExp(messages.onlyStatus(es.tracking.statuses.PAID)) }));

    await vi.waitFor(() => {
      expect(numbers()).toEqual(['#1002', '#1001']);
    });
    expect(router.state.location.search).toBe('?vista=hacer');
  });

  it('given nothing to do, when "Pedidos" opens, then it says so; a tab without orders too', async () => {
    open('/admin/pedidos', serverWith([]));

    expect(await screen.findByText(messages.emptyToDo)).toBeInTheDocument();
    await userEvent.click(await tab(messages.viewNames.enviados, 0));
    expect(await screen.findByText(messages.emptyInStatus)).toBeInTheDocument();
  });

  it('given a search typed, when the typing rests, then it goes trimmed, keeps the tab and stays in the address', async () => {
    const { api, router } = open('/admin/pedidos?vista=enviados', serverWith([row(1002, 'SHIPPED')]));

    await userEvent.type(await screen.findByLabelText(messages.search), '  pérez  ');

    await vi.waitFor(() => {
      expect(api.callsTo(ORDERS).at(-1)?.options.params?.query).toMatchObject({ q: 'pérez', page: 0 });
    });
    const params = new URLSearchParams(router.state.location.search);
    expect(params.get('buscar')).toBe('pérez');
    expect(params.get('vista')).toBe('enviados');
  });

  it('given an order number in the address, when it opens, then every order is searched and the field shows it', async () => {
    const { api } = open('/admin/pedidos?buscar=%231002', serverWith([row(1002, 'DELIVERED')]));

    await vi.waitFor(() => {
      expect(numbers()).toEqual(['#1002']);
    });
    expect(api.callsTo(ORDERS).map((call) => call.options.params?.query)).toContainEqual({ q: '#1002', page: 0 });
    expect(screen.getByLabelText(messages.search)).toHaveValue('#1002');
  });

  it('given a search of one letter, when typed, then the field says why and nothing is asked for', async () => {
    const { api } = open('/admin/pedidos', serverWith([]));
    await screen.findByText(messages.emptyToDo);
    const asked = api.callsTo(ORDERS).length;

    await userEvent.type(screen.getByLabelText(messages.search), 'a');
    await new Promise((resolve) => setTimeout(resolve, 400));

    expect(screen.getByLabelText(messages.search)).toHaveAccessibleDescription(messages.searchInvalid);
    expect(api.callsTo(ORDERS)).toHaveLength(asked);
  });

  it('given more orders, when the next page cannot be read, then the list stays and says so', async () => {
    open('/admin/pedidos?vista=todos', ({ params }: RequestOptions) =>
      params?.query?.page === 0 ? answer(200, { items: [row(1002, 'PAID')], hasMore: true }) : answer(500));
    await screen.findByText('#1002');

    await userEvent.click(screen.getByRole('button', { name: esAdmin.showMore }));

    expect(await screen.findByRole('alert')).toHaveTextContent(esAdmin.loadError);
    expect(numbers()).toEqual(['#1002']);
  });

  it('given dates in the address, when it opens, then they are asked for; reversed, nothing is asked and it says why', async () => {
    const { api } = open('/admin/pedidos?desde=2026-10-10&hasta=2026-10-10', serverWith([]));
    expect(await screen.findByText(messages.emptyFiltered)).toBeInTheDocument();
    expect(api.callsTo(ORDERS)[0]?.options.params?.query).toMatchObject({ from: '2026-10-10', to: '2026-10-10', page: 0 });

    const from = screen.getByLabelText(messages.from);
    await userEvent.clear(from);
    await userEvent.type(from, '2026-10-11');

    expect(await screen.findByText(messages.invalidPeriod)).toBeInTheDocument();
    expect(api.callsTo(ORDERS).map((call) => call.options.params?.query?.from)).not.toContain('2026-10-11');
  });

  it('given an order pressed, when it opens, then it shows beside the list, the address keeps it and "Atrás" closes it', async () => {
    const { router } = open('/admin/pedidos?vista=hacer', serverWith([row(1002, 'PAID')]));

    await userEvent.click(await screen.findByRole('link', { name: /#1002/ }));

    expect(await screen.findByText(esAdmin.orderDetail.notFound)).toBeInTheDocument();
    expect(router.state.location.search).toBe('?vista=hacer&pedido=o-1002');
    expect(numbers()).toEqual(['#1002']);
    await router.navigate(-1);
    expect(await screen.findByText(messages.chooseOne)).toBeInTheDocument();
  });

  it.each([0, 150, 290, 300, 310])('given a search being typed, when an order is pressed %i ms later, then it opens and stays open with the search (T-E8-49)', async (ms) => {
    const { router } = open('/admin/pedidos?vista=hacer', serverWith([row(1002, 'PAID'), row(1001, 'PAID')]));
    await screen.findByRole('link', { name: /#1002/ });

    await userEvent.type(screen.getByRole('searchbox'), '1002');
    await new Promise((resolve) => setTimeout(resolve, ms));
    await userEvent.click(await screen.findByRole('link', { name: /#1002/ }));

    await vi.waitFor(() => {
      expect(new URLSearchParams(router.state.location.search).get('buscar')).toBe('1002');
    });
    expect(new URLSearchParams(router.state.location.search).get('pedido')).toBe('o-1002');
    expect(await screen.findByText(esAdmin.orderDetail.notFound)).toBeInTheDocument();
  });
});

describe('the orders of several statuses as one list (T-E8-46)', () => {
  const order = (number: number, minute: number) => ({ number, createdAt: new Date(minute * 60_000) }) as OrderSummary;

  it('given a status with more behind, when joined, then no order older than its last one shows yet', () => {
    const pages = [
      { status: 'PAID' as const, items: [order(9, 90), order(7, 70)], hasMore: true },
      { status: 'PREPARING' as const, items: [order(8, 80), order(5, 50)], hasMore: false },
    ];

    expect(mergeStatusPages(pages).map(({ number }) => number)).toEqual([9, 8, 7]);
    expect(mergeStatusPages([...pages, { status: 'PAID', items: [order(6, 60)], hasMore: false }]).map(({ number }) => number))
      .toEqual([9, 8, 7, 6, 5]);
  });
});
