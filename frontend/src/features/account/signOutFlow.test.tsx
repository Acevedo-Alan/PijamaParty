import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api/client.ts';
import { es } from '../../i18n/es.ts';
import { answer, NO_CART, withHeader } from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';
import { keepCheckoutDraft, keptCheckoutDraft } from '../checkout/checkoutDraftStore.ts';
import { EMPTY_FORM } from '../checkout/checkoutForm.ts';
import { keepTrackingToken, keptTrackingToken } from '../checkout/trackingTokenStore.ts';
import { readRecentSearches, rememberSearch } from '../search/recentSearches.ts';

const ANA = { id: '00000000-0000-0000-0000-000000000001', email: 'ana@example.com', name: 'Ana Pérez', phone: null };
const ORDER = {
  id: '00000000-0000-0000-0000-00000000a001',
  number: 1007,
  status: 'PAID',
  totalCents: 1_500_000,
  createdAt: '2026-10-14T15:00:00Z',
};
const question = es.account.signOutQuestion;

/** A server with Ana's session, which the logout ends unless it fails. */
function stubServer(logout: () => Promise<unknown> = () => Promise.resolve(answer(204))) {
  let signedIn = true;
  vi.spyOn(api, 'GET').mockImplementation(((path: string, ...rest: unknown[]) =>
    (
      withHeader(
        (asked) =>
          Promise.resolve(
            asked === '/api/account/orders'
              ? signedIn
                ? answer(200, { orders: [ORDER], hasMore: false })
                : answer(401)
              : NO_CART,
          ),
        signedIn ? answer(200, ANA) : answer(401),
      ) as (path: string, ...rest: unknown[]) => unknown
    )(path, ...rest)) as never);
  return vi.spyOn(api, 'POST').mockImplementation((async () => {
    const response = await logout();
    signedIn = false;
    return response;
  }) as never);
}

async function pressSignOut() {
  await userEvent.click(await screen.findByRole('button', { name: es.account.menu }));
  await userEvent.click(within(screen.getByRole('banner')).getByRole('button', { name: es.account.signOut }));
}

describe('"Salir" leaves nothing behind (T-E7-148, UC-19)', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
    localStorage.clear();
  });

  it('given a customer on "Mis pedidos", when it signs out and goes back or reloads, then it must sign in and no order shows', async () => {
    const post = stubServer();
    rememberSearch('pijama');
    keepTrackingToken('a-token');
    const { router, client, unmount } = renderRoute('/cuenta/pedidos');
    expect(await screen.findByText(es.tracking.title(1007))).toBeInTheDocument();

    await pressSignOut();

    expect(await screen.findByText(es.account.signedOutNotice)).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith('/api/account/logout');
    expect(router.state.location.pathname).toBe('/');
    expect(JSON.stringify(client.getQueryCache().getAll().map((query) => query.state.data ?? null))).not.toMatch(/ana@example|1007/);
    expect(keptTrackingToken()).toBeNull();
    expect(readRecentSearches()).toEqual(['pijama']);

    await router.navigate(-1);

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/cuenta/ingresar');
    });
    expect(screen.queryByText(es.tracking.title(1007))).not.toBeInTheDocument();
    unmount();

    const reloaded = renderRoute('/cuenta/pedidos');
    await waitFor(() => {
      expect(reloaded.router.state.location.pathname).toBe('/cuenta/ingresar');
    });
    expect(screen.queryByText(es.tracking.title(1007))).not.toBeInTheDocument();
  });

  it('given a server that does not answer, when "Salir" is pressed, then the customer stays in and is told so', async () => {
    stubServer(() => Promise.reject(new TypeError('no connection')));
    renderRoute('/preguntas-frecuentes');

    await pressSignOut();

    const notice = await screen.findByText(es.account.signOutFailed);
    expect(notice.closest('[role="status"]')).not.toBeNull();
    expect(screen.queryByText(es.account.signedOutNotice)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: es.account.signOut })).not.toHaveAttribute('aria-disabled');
    expect(screen.getByRole('button', { name: es.account.menu })).toBeInTheDocument();
  });

  it('given a purchase halfway, when "Salir" is pressed, then it asks first, and only "Salir igual" signs out', async () => {
    const post = stubServer();
    keepCheckoutDraft({ form: EMPTY_FORM, addressId: null, provider: 'MERCADOPAGO' });
    renderRoute('/preguntas-frecuentes');

    await pressSignOut();
    const dialog = await screen.findByRole('dialog', { name: question.title });
    await userEvent.click(within(dialog).getByRole('button', { name: question.stay }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: question.title })).not.toBeInTheDocument();
    });
    expect(post).not.toHaveBeenCalled();
    expect(keptCheckoutDraft()).not.toBeNull();

    // The list of "Mi cuenta" stayed open under the question.
    await userEvent.click(screen.getByRole('button', { name: es.account.signOut }));
    await userEvent.click(await screen.findByRole('button', { name: question.leave }));

    expect(await screen.findByText(es.account.signedOutNotice)).toBeInTheDocument();
    expect(post).toHaveBeenCalledOnce();
    expect(keptCheckoutDraft()).toBeNull();
  });
});
