import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { formatDate } from '../../i18n/formatDate.ts';
import { signedIn, stubApi } from '../../test/adminApi.ts';
import { answer } from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';
import { shortcutStart } from './storeDates.ts';

const messages = esAdmin.customerList;
const CUSTOMERS = 'GET /api/admin/customers';
const PROFILE = 'GET /api/admin/customers/{id}';

function customer(id: string, name: string, email: string, orders: number, registeredAt = '2026-10-05T15:00:00Z') {
  return { id, name, email, registeredAt, orders };
}

const names = () => Array.from(document.querySelectorAll('[data-list-row]')).map((row) => row.querySelector('.font-semibold')?.textContent);

describe('customers (UC-34, T-E8-10)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given customers, when "Clientes" opens, then each shows its name, email, registration date and orders', async () => {
    const api = stubApi({
      'GET /api/admin/auth/me': signedIn,
      [CUSTOMERS]: [
        answer(200, { items: [customer('u-2', 'Juan Pérez', 'juan@example.com', 0)], hasMore: true }),
        answer(200, { items: [customer('u-1', 'Ana Gómez', 'ana@example.com', 3)], hasMore: false }),
      ],
    });
    renderRoute('/admin/clientes');

    const juan = within((await screen.findByText('Juan Pérez')).closest('li') as HTMLElement);
    expect(juan.getByText(messages.orders(0))).toBeInTheDocument();
    expect(juan.getByText('juan@example.com')).toBeInTheDocument();
    expect(juan.getByText(messages.since(formatDate(new Date('2026-10-05T15:00:00Z'))))).toBeInTheDocument();
    // The next page is read by itself, so the groups count it too (T-E8-44).

    const ana = within((await screen.findByText('Ana Gómez')).closest('li') as HTMLElement);
    expect(ana.getByText(messages.orders(3))).toBeInTheDocument();
    expect(api.callsTo(CUSTOMERS).map((call) => call.options.params?.query)).toEqual([{ page: 0 }, { page: 1 }]);
  });

  it('given a search typed, when the typing rests, then it goes trimmed once and stays in the address (T-E8-44)', async () => {
    const api = stubApi({
      'GET /api/admin/auth/me': signedIn,
      [CUSTOMERS]: answer(200, { items: [customer('u-1', 'Ana Gómez', 'ana@example.com', 3)], hasMore: false }),
    });
    const { router } = renderRoute('/admin/clientes');
    const filters = within(await screen.findByRole('search', { name: messages.filters }));

    await userEvent.type(filters.getByLabelText(messages.search), '  gómez ');

    await vi.waitFor(() => {
      expect(api.callsTo(CUSTOMERS).at(-1)?.options.params?.query).toEqual({ page: 0, q: 'gómez' });
    });
    expect(new URLSearchParams(router.state.location.search).get('buscar')).toBe('gómez');
    expect(api.callsTo(CUSTOMERS)).toHaveLength(2);
    expect(filters.queryByRole('button', { name: 'Buscar' })).not.toBeInTheDocument();
  });

  it('given a search being typed, when a customer is pressed before the typing rests, then its card opens and stays, with the search (T-E8-49)', async () => {
    stubApi({
      'GET /api/admin/auth/me': signedIn,
      'GET /api/admin/customers/{id}': answer(404, {}),
      [CUSTOMERS]: answer(200, { items: [customer('u-1', 'Ana Gómez', 'ana@example.com', 4)], hasMore: false }),
    });
    const { router } = renderRoute('/admin/clientes');
    await screen.findByText('Ana Gómez');

    await userEvent.type(screen.getByLabelText(messages.search), 'ana');
    await userEvent.click(screen.getByRole('link', { name: /Ana Gómez/ }));
    await new Promise((resolve) => setTimeout(resolve, 400));

    const address = new URLSearchParams(router.state.location.search);
    expect([address.get('buscar'), address.get('cliente')]).toEqual(['ana', 'u-1']);
  });

  it('given dates in the address, when the list opens, then they are asked for and nothing matching says so', async () => {
    const api = stubApi({
      'GET /api/admin/auth/me': signedIn,
      [CUSTOMERS]: answer(200, { items: [], hasMore: false }),
    });
    renderRoute('/admin/clientes?desde=2026-10-01&hasta=2026-10-15&buscar=x');

    expect(await screen.findByText(messages.emptyFiltered)).toBeInTheDocument();
    expect(api.callsTo(CUSTOMERS)[0]?.options.params?.query).toEqual({
      page: 0,
      from: '2026-10-01',
      to: '2026-10-15',
    });
    expect(screen.getByLabelText(messages.from)).toHaveValue('2026-10-01');
  });

  it('given reversed dates, when chosen, then nothing is asked for and the field says why', async () => {
    const api = stubApi({
      'GET /api/admin/auth/me': signedIn,
      [CUSTOMERS]: answer(200, { items: [], hasMore: false }),
    });
    renderRoute('/admin/clientes?desde=2026-10-16&hasta=2026-10-15');

    expect(await screen.findByText(messages.invalidPeriod)).toBeInTheDocument();
    expect(screen.getByLabelText(messages.from)).toHaveAttribute('aria-invalid', 'true');
    expect(api.callsTo(CUSTOMERS)).toHaveLength(0);
  });

  it('given a search of one letter, when typed, then the field says why and nothing is asked', async () => {
    const api = stubApi({
      'GET /api/admin/auth/me': signedIn,
      [CUSTOMERS]: answer(200, { items: [], hasMore: false }),
    });
    renderRoute('/admin/clientes');
    await screen.findByText(messages.empty);

    await userEvent.type(screen.getByLabelText(messages.search), 'a');
    await new Promise((resolve) => setTimeout(resolve, 400));

    expect(screen.getByLabelText(messages.search)).toHaveAccessibleDescription(messages.searchInvalid);
    expect(api.callsTo(CUSTOMERS)).toHaveLength(1);
  });

  it('given customers with 0, 1 and 4 orders, when a group or an order is chosen, then the chips count them, the list follows and the address keeps it (T-E8-44)', async () => {
    stubApi({
      'GET /api/admin/auth/me': signedIn,
      [CUSTOMERS]: answer(200, { items: [
        customer('u-3', 'Eva Díaz', 'eva@example.com', 1, new Date().toISOString()),
        customer('u-2', 'Juan Pérez', 'juan@example.com', 0),
        customer('u-1', 'Ana Gómez', 'ana@example.com', 4),
      ], hasMore: false }),
    });
    const { router } = renderRoute('/admin/clientes');
    await screen.findByText('Eva Díaz');
    const { segmentNames } = messages;
    for (const [name, count] of [[segmentNames.WITH_ORDERS, 2], [segmentNames.WITHOUT_ORDERS, 1], [segmentNames.FREQUENT, 1], [segmentNames.NEW, 1]] as const) {
      expect(screen.getByRole('button', { name: `${name} ${String(count)}` })).toHaveAttribute('aria-pressed', 'false');
    }

    await userEvent.selectOptions(screen.getByLabelText(messages.order), messages.orderMostOrders);
    expect(names()).toEqual(['Ana Gómez', 'Eva Díaz', 'Juan Pérez']);
    await userEvent.click(screen.getByRole('button', { name: new RegExp(`^${segmentNames.WITH_ORDERS}`) }));

    expect(names()).toEqual(['Ana Gómez', 'Eva Díaz']);
    expect(screen.getByText(messages.counter(2))).toBeInTheDocument();
    expect(router.state.location.search).toBe('?orden=pedidos&grupo=con-pedidos');
  });

  it('given "Este mes", when pressed, then it asks from the 1st, and pressed again it asks for all (T-E8-44)', async () => {
    const api = stubApi({ 'GET /api/admin/auth/me': signedIn, [CUSTOMERS]: answer(200, { items: [], hasMore: false }) });
    renderRoute('/admin/clientes');

    await userEvent.click(await screen.findByRole('button', { name: esAdmin.dateShortcuts.MONTH }));

    await vi.waitFor(() => {
      expect(api.callsTo(CUSTOMERS).at(-1)?.options.params?.query).toEqual({ page: 0, from: shortcutStart('MONTH') });
    });
    const chip = screen.getByRole('button', { name: esAdmin.dateShortcuts.MONTH });
    expect(chip).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(chip);
    expect(chip).toHaveAttribute('aria-pressed', 'false');
  });

  it('given the keyboard, when the arrows, Enter and Escape are pressed on the rows, then they move, open the card without leaving the list and close it, the focus back on the row (T-E8-44)', async () => {
    const api = stubApi({
      'GET /api/admin/auth/me': signedIn,
      [CUSTOMERS]: answer(200, { items: [customer('u-2', 'Juan Pérez', 'juan@example.com', 0), customer('u-1', 'Ana Gómez', 'ana@example.com', 4)], hasMore: false }),
      [PROFILE]: answer(404, { problem: 'CUSTOMER_NOT_FOUND' }),
    });
    const { router } = renderRoute('/admin/clientes');
    const juan = await screen.findByRole('link', { name: /Juan Pérez/ });
    expect(screen.getByText(messages.chooseOne)).toBeInTheDocument();
    juan.focus();

    await userEvent.keyboard('{ArrowDown}');
    const ana = screen.getByRole('link', { name: /Ana Gómez/ });
    expect(ana).toHaveFocus();
    // Moving opens nothing: each opening is recorded in "Actividad".
    expect(api.callsTo(PROFILE)).toHaveLength(0);
    await userEvent.keyboard('{Enter}');

    expect(await screen.findByText(esAdmin.customerProfile.notFound)).toBeInTheDocument();
    expect(router.state.location.search).toBe('?cliente=u-1');
    expect(ana).toHaveAttribute('aria-current', 'true');
    await userEvent.keyboard('{Escape}');
    expect(router.state.location.search).toBe('');
    expect(ana).toHaveFocus();

    await act(() => router.navigate(-1));
    expect(router.state.location.search).toBe('?cliente=u-1');
  });
});
