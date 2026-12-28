import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { shipping, signedIn, stubApi } from '../../test/adminApi.ts';
import { answer } from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';
import type { SetupEntry, SetupItem } from './setupGuideApi.ts';

const messages = esAdmin.dashboard.setupGuide;
const GUIDE = 'GET /api/admin/setup-guide';
const ITEMS: SetupItem[] = ['WHATSAPP', 'EMAIL', 'SIZE_GUIDES', 'PRODUCT_PHOTOS', 'INSTAGRAM', 'HOME_BANNER'];

/** Every item done but the ones given; the API still sends the first names, which the card no longer shows. */
function guide(changes: Partial<Record<SetupItem, Partial<SetupEntry> & { names?: { id: string; name: string }[] }>> = {}) {
  return answer(200, {
    items: ITEMS.map((item) => ({ item, state: 'DONE', total: 0, names: [], ...changes[item] })),
  });
}

const SETTINGS = 'GET /api/admin/store/settings';
const SHIPPING = 'GET /api/admin/shipping';
const PROVIDERS = 'GET /api/checkout/payment-providers';
const COMPLETE = {
  version: 1, lowStockThreshold: 3, email: 'tienda@example.com', whatsAppNumber: '3420000000', legalName: 'Tienda',
  taxId: '20-00000000-1', vatCondition: 'Monotributo', legalAddress: 'Calle 1',
};
/** T-E8-43: what the store cannot open without, all in place. */
const OPENING_DONE = {
  [SETTINGS]: answer(200, COMPLETE),
  [SHIPPING]: answer(200, shipping({ SANTA_FE: 100_000 })),
  [PROVIDERS]: answer(200, { providers: ['MERCADOPAGO'], mercadoPagoPublicKey: 'TEST-public-key' }),
};

/** The summary's figures; the card only takes how many products are published. */
function summary(publishedProducts: number) {
  return answer(200, {
    sales: { period: 'MONTH', from: '2026-10-01', to: '2026-10-15', amountCents: 0, orders: 0 },
    totals: { publishedProducts, customers: 0, newCustomersThisMonth: 0 },
  });
}

/** The summary around the card: its other reads fail quietly, as they are not what these tests look at. */
function stub(routes: Parameters<typeof stubApi>[0]) {
  return stubApi({
    'GET /api/admin/auth/me': signedIn,
    'GET /api/admin/dashboard': summary(286),
    ...OPENING_DONE,
    'GET /api/admin/activity': answer(200, { items: [], hasMore: false }),
    ...routes,
  });
}

const card = () => within(screen.getByRole('region', { name: messages.title }));

async function expand() {
  await userEvent.click(await screen.findByRole('button', { name: messages.showSteps }));
}

describe('"Lista para abrir" on the summary (UC-46, T-E8-32, T-E8-43)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given 6 of 8 items ready, when the summary opens, then the card is one line with its progress and the steps hidden behind "Ver pasos"', async () => {
    stub({ [GUIDE]: guide({
      SIZE_GUIDES: { state: 'PENDING', total: 2 }, PRODUCT_PHOTOS: { state: 'PENDING', total: 286 },
    }) });

    renderRoute('/admin');

    const toggle = await screen.findByRole('button', { name: messages.showSteps });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    const progress = card().getByRole('progressbar', { name: messages.ready(6, 8) });
    expect(progress).toHaveAttribute('value', '6');
    expect(progress).toHaveAttribute('max', '8');
    expect(card().queryByRole('link')).toBeNull();
  });

  it('given 286 published products without a photo, when the steps are shown, then the row counts them, names none and leads to the list; a done item has no action', async () => {
    stub({ [GUIDE]: guide({
      PRODUCT_PHOTOS: { state: 'PENDING', total: 286, names: [{ id: 'p-1', name: 'TOALLON KUROMI' }] },
    }) });
    renderRoute('/admin');

    await expand();

    const photos = messages.items.PRODUCT_PHOTOS;
    expect(card().getByText('(286)')).toBeInTheDocument();
    expect(card().queryByText('TOALLON KUROMI')).toBeNull();
    expect(card().getByRole('link', { name: messages.actionLabel(photos.action, photos.title) }))
      .toHaveAttribute('href', '/admin/productos');
    // The size guides are done: the row reads as done and offers nothing.
    const guides = card().getByText(messages.items.SIZE_GUIDES.title).closest('li');
    expect(guides).toHaveTextContent(messages.states.DONE);
    expect(within(guides as HTMLElement).queryByRole('link')).toBeNull();
    expect(within(guides as HTMLElement).queryByRole('button')).toBeNull();
  });

  it('given the steps shown once, when the summary opens again, then they are still shown', async () => {
    stub({ [GUIDE]: guide({ INSTAGRAM: { state: 'PENDING' } }) });
    const first = renderRoute('/admin');
    await expand();
    first.unmount();

    renderRoute('/admin');

    expect(await screen.findByRole('button', { name: messages.hideSteps })).toHaveAttribute('aria-expanded', 'true');
  });

  it('given a store without WhatsApp, CUIT, shipping costs, Mercado Pago or products, when the steps are shown, then each says what is missing and links to where it is completed (T-E8-43)', async () => {
    stub({
      [GUIDE]: guide(),
      [SETTINGS]: answer(200, { ...COMPLETE, whatsAppNumber: null, taxId: null }),
      [SHIPPING]: answer(200, shipping()),
      [PROVIDERS]: answer(200, { providers: ['MERCADOPAGO'], mercadoPagoPublicKey: null }),
      'GET /api/admin/dashboard': summary(0),
    });
    renderRoute('/admin');

    await expand();

    expect(card().getByRole('progressbar', { name: messages.ready(4, 8) })).toBeInTheDocument();
    const { STORE_DATA, SHIPPING: COSTS, MERCADO_PAGO, PRODUCTS } = messages.opening;
    expect(card().getByText(messages.missing([messages.missingNames.whatsAppNumber, messages.missingNames.taxId]))).toBeInTheDocument();
    const linkTo = (title: string) => card().getByRole('link', { name: messages.actionLabel(messages.configure, title) });
    expect(linkTo(STORE_DATA)).toHaveAttribute('href', '/admin/datos-de-la-tienda');
    expect(linkTo(COSTS)).toHaveAttribute('href', '/admin/envios');
    expect(linkTo(PRODUCTS)).toHaveAttribute('href', '/admin/productos');
    expect(within(card().getByText(MERCADO_PAGO).closest('li') as HTMLElement).getByText(messages.mercadoPagoPending)).toBeInTheDocument();
  });

  it('given Mercado Pago configured, when the steps are shown, then the row is done and the key is nowhere on the page (T-E8-43)', async () => {
    stub({ [GUIDE]: guide({ INSTAGRAM: { state: 'PENDING' } }) });
    const { container } = renderRoute('/admin');

    await expand();

    expect(card().getByText(messages.opening.MERCADO_PAGO).closest('li')).toHaveTextContent(messages.states.DONE);
    expect(card().getByText(messages.provinces(1))).toBeInTheDocument();
    expect(card().getByText(messages.published(286))).toBeInTheDocument();
    expect(container.innerHTML).not.toContain('TEST-public-key');
  });

  it('given the shipping costs cannot be read, when the steps are shown, then that row says so and the card stays (T-E8-43)', async () => {
    stub({ [GUIDE]: guide(), [SHIPPING]: answer(500) });
    renderRoute('/admin');

    await expand();

    expect(card().getByText(messages.opening.SHIPPING).closest('li')).toHaveTextContent(messages.unknown);
  });

  it('given the banner pending, when "Omitir" is pressed, then the server keeps it omitted and its row offers to show it again', async () => {
    const api = stub({
      [GUIDE]: [guide({ HOME_BANNER: { state: 'PENDING' }, SIZE_GUIDES: { state: 'PENDING', total: 1 } }),
        guide({ HOME_BANNER: { state: 'OMITTED' }, SIZE_GUIDES: { state: 'PENDING', total: 1 } })],
      'PUT /api/admin/setup-guide/omitted/{item}': answer(204),
      'DELETE /api/admin/setup-guide/omitted/{item}': answer(204),
    });
    renderRoute('/admin');
    await expand();
    const banner = messages.items.HOME_BANNER.title;

    await userEvent.click(card().getByRole('button', { name: messages.omitLabel(banner) }));

    const showAgain = await card().findByRole('button', { name: messages.showAgainLabel(banner) });
    expect(api.callsTo('PUT /api/admin/setup-guide/omitted/{item}')[0]?.options)
      .toEqual({ params: { path: { item: 'HOME_BANNER' } } });
    expect(showAgain.closest('li')).toHaveTextContent(messages.states.OMITTED);
    await userEvent.click(showAgain);
    await waitFor(() => {
      expect(api.callsTo('DELETE /api/admin/setup-guide/omitted/{item}')[0]?.options)
        .toEqual({ params: { path: { item: 'HOME_BANNER' } } });
    });
  });

  it('given a failed "Omitir", when it answers, then the card says the change was not saved', async () => {
    stub({
      [GUIDE]: guide({ INSTAGRAM: { state: 'PENDING' } }),
      'PUT /api/admin/setup-guide/omitted/{item}': answer(500),
    });
    renderRoute('/admin');
    await expand();

    await userEvent.click(card().getByRole('button', { name: messages.omitLabel(messages.items.INSTAGRAM.title) }));

    expect(await card().findByRole('alert')).toHaveTextContent(messages.saveError);
  });

  it('given everything done or omitted, when the summary opens, then there is no card (T-E8-43)', async () => {
    const api = stub({ [GUIDE]: guide({ INSTAGRAM: { state: 'OMITTED' } }) });

    renderRoute('/admin');

    await screen.findByRole('region', { name: esAdmin.dashboard.totals.title });
    await waitFor(() => {
      expect(api.callsTo(PROVIDERS)).toHaveLength(1);
    });
    expect(screen.queryByRole('region', { name: messages.title })).toBeNull();
  });

  it('given the guide failing, when the summary opens, then the card says so inside it, with "Reintentar"', async () => {
    stub({ [GUIDE]: answer(500) });

    renderRoute('/admin');

    // Its own read and its own message: the summary's error is another one (DashboardPage.test.tsx).
    expect(await screen.findByText(messages.loadError)).toBeInTheDocument();
    expect(card().getByText(messages.loadError)).toBeInTheDocument();
    expect(card().getByRole('button', { name: esAdmin.retry })).toBeInTheDocument();
  });
});
