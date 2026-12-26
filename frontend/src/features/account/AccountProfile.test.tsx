import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api/client.ts';
import { es } from '../../i18n/es.ts';
import { answer, NO_CART, withHeader } from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';
import { profileProgress } from './profileSteps.ts';

const messages = es.account.summary;
const ANA = { id: '00000000-0000-0000-0000-000000000001', email: 'ana@example.com', name: 'Ana Pérez', phone: null as string | null };
const HOME = {
  id: '00000000-0000-0000-0000-0000000000d1',
  street: 'San Martín',
  number: '1234',
  floor: null,
  apartment: null,
  city: 'Santa Fe',
  province: 'SANTA_FE' as const,
  postalCode: '3000',
  primary: true,
};

function stubAccount(phone: string | null, addresses: unknown[] | 'broken') {
  vi.spyOn(api, 'GET').mockImplementation(
    withHeader((path) => {
      switch (path) {
        case '/api/account/orders':
          return Promise.resolve(answer(200, { orders: [], hasMore: false }));
        case '/api/account/addresses':
          return Promise.resolve(addresses === 'broken' ? answer(500) : answer(200, addresses));
        case '/api/account/identities':
          return Promise.resolve(answer(200, { hasPassword: true, identities: [] }));
        case '/api/account/oauth2/providers':
          return Promise.resolve(answer(200, { providers: [] }));
        default:
          return Promise.resolve(NO_CART);
      }
    }, answer(200, { ...ANA, phone })),
  );
}

describe('the profile of the summary (T-E7-127)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given what a customer has, when its progress is counted, then the email is always done and each other thing adds one', () => {
    expect(profileProgress(ANA, []).done).toBe(1);
    expect(profileProgress({ ...ANA, phone: '3425551234' }, []).done).toBe(2);
    expect(profileProgress(ANA, [HOME]).done).toBe(2);
    expect(profileProgress(ANA, [{ ...HOME, primary: false }]).done).toBe(1);
    expect(profileProgress({ ...ANA, phone: '3425551234' }, [HOME])).toMatchObject({ done: 3, total: 3 });
  });

  it('given a new customer, when the summary opens, then the bar says 1 of 3, and the empty places have the chibi and a button', async () => {
    stubAccount(null, []);
    renderRoute('/cuenta');

    const bar = await screen.findByRole('progressbar', { name: messages.profile.count(1, 3) });
    expect(bar).toHaveAttribute('aria-valuemin', '0');
    expect(bar).toHaveAttribute('aria-valuenow', '1');
    expect(bar).toHaveAttribute('aria-valuemax', '3');
    for (const [text, action] of [
      [es.account.orders.empty, es.account.orders.goShopping],
      [messages.noAddresses, messages.addAddress],
    ] as const) {
      const empty = (await screen.findByText(text)).closest<HTMLElement>('.account-empty');
      if (empty === null) {
        throw new Error('An empty state expected');
      }
      expect(empty.querySelector('.chibi')).toHaveAttribute('aria-hidden', 'true');
      expect(within(empty).getByRole('link', { name: action })).toBeInTheDocument();
    }
  });

  it('given no phone, when its "Agregar" is pressed, then "Datos y acceso" opens with the field ready', async () => {
    stubAccount(null, [HOME]);
    const { router } = renderRoute('/cuenta');

    await userEvent.click(await screen.findByRole('link', { name: messages.profile.add.phone }));

    expect(router.state.location.pathname).toBe('/cuenta/datos');
    expect(await screen.findByRole('textbox', { name: /teléfono/i })).toBeInTheDocument();
  });

  it('given no address, when its "Agregar" is pressed, then "Mis direcciones" opens with the form ready', async () => {
    stubAccount('3425551234', []);
    const { router } = renderRoute('/cuenta');

    await userEvent.click(await screen.findByRole('link', { name: messages.profile.add.address }));

    expect(router.state.location.pathname).toBe('/cuenta/direcciones');
    expect(await screen.findByLabelText(/calle/i)).toBeInTheDocument();
  });

  it('given a whole profile, when the summary opens, then a warm line takes the place of the list', async () => {
    stubAccount('3425551234', [HOME]);
    renderRoute('/cuenta');

    expect(await screen.findByText(messages.profile.complete)).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('given addresses that cannot be read, when the summary opens, then nothing is said of the profile', async () => {
    stubAccount(null, 'broken');
    renderRoute('/cuenta');

    await screen.findByText(es.account.orders.empty);
    expect(screen.queryByText(messages.profile.title)).not.toBeInTheDocument();
  });
});
