import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api/client.ts';
import { es } from '../../i18n/es.ts';
import { cart, cartItem } from '../../test/cartApi.ts';
import { NO_CART, withHeader } from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';

const KEY = 'pp-cart-changed';

/** The server's cart, which another tab may change; counts how many times this tab reads it. */
function serverCart(first: unknown) {
  const server = { cart: first, reads: 0 };
  vi.spyOn(api, 'GET').mockImplementation(
    withHeader((path: string) => {
      if (path !== '/api/cart') {
        return Promise.resolve(NO_CART);
      }
      server.reads += 1;
      return Promise.resolve(server.cart);
    }),
  );
  return server;
}

const cartButton = (units: number) => screen.findByRole('button', { name: es.cart.open(units) });

describe('the cart in the other tabs of the browser (UC-09, T-E2-14)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given a cart changed in another tab, when it says so, then this one reads it again', async () => {
    const server = serverCart(cart([cartItem()]));
    renderRoute('/terminos');
    await cartButton(1);

    server.cart = cart([cartItem({ quantity: 3 })]);
    localStorage.setItem(KEY, 'another-tab');
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
    });

    expect(await cartButton(3)).toBeInTheDocument();
  });

  it('given a tab that slept through the change, when it shows again, then it reads the cart once', async () => {
    const server = serverCart(cart([cartItem()]));
    renderRoute('/terminos');
    await cartButton(1);
    const before = server.reads;

    server.cart = cart([cartItem({ quantity: 2 })]);
    localStorage.setItem(KEY, 'while-asleep');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('pageshow'));
    });

    expect(await cartButton(2)).toBeInTheDocument();
    expect(server.reads).toBe(before + 1);
  });

  it('given no change, when the tab shows again, then it does not read the cart again', async () => {
    const server = serverCart(cart([cartItem()]));
    renderRoute('/terminos');
    await cartButton(1);
    const before = server.reads;

    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new StorageEvent('storage', { key: 'pp-consent' }));
    });

    expect(server.reads).toBe(before);
  });

  it('given a change in this tab, when it succeeds, then the others learn that it changed and nothing of the cart', async () => {
    const server = serverCart(cart([cartItem()]));
    vi.spyOn(api, 'DELETE').mockResolvedValue(NO_CART);
    renderRoute('/terminos');
    await userEvent.click(await cartButton(1));
    const before = server.reads;

    await userEvent.click(await screen.findByRole('button', { name: /^Quitar/ }));

    await waitFor(() => {
      expect(localStorage.getItem(KEY)).toMatch(/^[0-9a-f-]{36}$/);
    });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(server.reads).toBe(before);
  });
});
