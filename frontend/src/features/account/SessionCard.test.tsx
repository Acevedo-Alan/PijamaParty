import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api/client.ts';
import { es } from '../../i18n/es.ts';
import css from './sessionCard.css?raw';
import chibiCss from '../../components/chibi/chibi.css?raw';
import { answer, NO_CART, withHeader } from '../../test/catalogApi.ts';
import { forgetMotionPreference, preferReducedMotion } from '../../test/reducedMotion.ts';
import { renderRoute } from '../../test/renderRoute.tsx';
import { GOODBYE_MS, LEAVING_MIN_MS } from './signOutFlow.tsx';
import { WELCOME_MS } from './welcome.tsx';

const ANA = { id: '00000000-0000-0000-0000-000000000001', email: 'ana@example.com', name: 'Ana Pérez', phone: null };
const WELCOME = es.account.welcomeNotice('Ana');

function stubServer(signedIn: boolean) {
  vi.spyOn(api, 'GET').mockImplementation(
    withHeader(() => Promise.resolve(NO_CART), signedIn ? answer(200, ANA) : answer(401)),
  );
}

/** Lets `ms` pass, with whatever the answers and React do meanwhile. */
const pass = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

const card = () => document.querySelector('.session-card-place');
const text = () => card()?.querySelector('p')?.textContent;
const mood = () => card()?.querySelector('.chibi')?.getAttribute('data-mood');

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  sessionStorage.clear();
});

describe('the card of "Salir" (T-E7-152)', () => {
  async function pressSignOut() {
    fireEvent.click(await screen.findByRole('button', { name: es.account.menu }));
    const exit = screen.getByRole('button', { name: es.account.signOut });
    fireEvent.click(exit);
    // A double tap.
    fireEvent.click(exit);
    await pass(1);
  }

  it('given a quick server, when "Salir" is pressed twice, then one request goes, "Saliendo…" stays its shortest time, "¡Hasta pronto!" about a second, and the page stays', async () => {
    stubServer(true);
    const post = vi.spyOn(api, 'POST').mockResolvedValue(answer(204));
    const { router, client } = renderRoute('/preguntas-frecuentes');

    await pressSignOut();

    expect(text()).toBe(es.account.signingOut);
    expect(mood()).toBe('asleep');
    const region = card()?.closest('[role="status"]');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(card()).toHaveAttribute('data-variant', 'out');
    // The account does not wait for the card.
    expect(client.getQueryData(['account', 'me'])).toBeNull();
    await pass(LEAVING_MIN_MS - 200);
    expect(text()).toBe(es.account.signingOut);

    await pass(200);

    expect(text()).toBe(es.account.goodbye);
    expect(mood()).toBe('success');
    expect(card()?.closest('[role="status"]')).toBe(region);

    await pass(GOODBYE_MS + 50);
    await waitFor(() => {
      expect(card()).toBeNull();
    });
    expect(post).toHaveBeenCalledOnce();
    expect(router.state.location.pathname).toBe('/preguntas-frecuentes');
    // The focus was on "Salir", which is gone.
    expect(document.activeElement).not.toBe(document.body);
  });

  it('given a server that does not answer, when "Salir" is pressed, then no goodbye shows, the customer stays in, and "Reintentar" signs out', async () => {
    stubServer(true);
    const post = vi
      .spyOn(api, 'POST')
      .mockRejectedValueOnce(new TypeError('no connection'))
      .mockResolvedValue(answer(204));
    renderRoute('/preguntas-frecuentes');

    await pressSignOut();
    await pass(LEAVING_MIN_MS);

    expect(text()).toBe(es.account.signOutFailed);
    expect(mood()).toBe('error');
    expect(screen.queryByText(es.account.goodbye)).not.toBeInTheDocument();
    expect(document.querySelector('.session-veil')).toBeNull();
    expect(screen.getByRole('button', { name: es.account.menu })).toBeInTheDocument();
    // It waits for the customer.
    await pass(10_000);
    expect(text()).toBe(es.account.signOutFailed);

    fireEvent.click(within(card() as HTMLElement).getByRole('button', { name: es.account.signOutRetry }));
    await pass(LEAVING_MIN_MS + 50);

    expect(text()).toBe(es.account.goodbye);
    expect(post).toHaveBeenCalledTimes(2);
  });

  it('given a failure, when it is closed, then the customer goes on signed in', async () => {
    stubServer(true);
    vi.spyOn(api, 'POST').mockRejectedValue(new TypeError('no connection'));
    renderRoute('/preguntas-frecuentes');
    await pressSignOut();
    await pass(LEAVING_MIN_MS);

    fireEvent.click(screen.getByRole('button', { name: es.account.closeNotice }));

    await waitFor(() => {
      expect(card()).toBeNull();
    });
    expect(screen.getByRole('button', { name: es.account.signOut })).not.toHaveAttribute('aria-disabled');
  });
});

describe('the welcome (T-E7-152)', () => {
  async function signIn(path: string) {
    stubServer(false);
    vi.spyOn(api, 'POST').mockResolvedValue(answer(200, ANA));
    const view = renderRoute(path);
    fireEvent.change(await screen.findByLabelText(es.account.email), { target: { value: ANA.email } });
    fireEvent.change(screen.getByLabelText(es.account.password), { target: { value: 'una-clave-larga' } });
    fireEvent.click(screen.getByRole('button', { name: es.account.signIn.send }));
    return view;
  }

  it('given a sign-in, when it succeeds, then the card greets by the first name and goes by itself', async () => {
    const { router } = await signIn('/cuenta/ingresar');

    expect(await screen.findByText(WELCOME)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    expect(card()).toHaveAttribute('data-variant', 'in');
    expect(card()?.closest('[role="status"]')).toHaveAttribute('aria-live', 'polite');
    expect(document.querySelector('.session-veil')).toBeNull();
    expect(card()?.contains(document.activeElement)).toBe(false);

    await pass(WELCOME_MS);
    await waitFor(() => {
      expect(card()).toBeNull();
    });
  });

  it('given the card, when it is closed and the customer goes to another page or reloads, then it does not come back', async () => {
    const { router, unmount } = await signIn('/cuenta/ingresar');
    await screen.findByText(WELCOME);

    fireEvent.click(screen.getByRole('button', { name: es.account.closeNotice }));
    await waitFor(() => {
      expect(card()).toBeNull();
    });
    await act(() => router.navigate('/preguntas-frecuentes'));
    expect(card()).toBeNull();
    unmount();

    stubServer(true);
    renderRoute('/');
    await screen.findByRole('button', { name: es.account.menu });
    await pass(100);
    expect(card()).toBeNull();
  });

  it.each(['/checkout', '/pedido/abc?pago=1'])('given a sign-in on the way to %s, when it succeeds, then no card is over it', async (path) => {
    const { router } = await signIn(`/cuenta/ingresar?volver=${encodeURIComponent(path)}`);

    await waitFor(() => {
      expect(router.state.location.pathname + router.state.location.search).toBe(path);
    });
    await pass(100);
    expect(card()).toBeNull();
  });

  it('given a card on screen, when the customer goes to the checkout, then it goes', async () => {
    const { router } = await signIn('/cuenta/ingresar');
    await screen.findByText(WELCOME);

    await act(() => router.navigate('/checkout'));

    await waitFor(() => {
      expect(card()).toBeNull();
    });
  });
});

describe('the card under reduced motion (T-E7-152)', () => {
  afterEach(forgetMotionPreference);

  it('given its styles, when read, then it is out of the flow and nothing moves unless motion is welcome', () => {
    expect(css).toMatch(/\.session-card-place \{[^}]*position: fixed;/);
    expect(css).toMatch(/\.session-veil \{[^}]*pointer-events: none;/);
    expect(css).not.toMatch(/animation|transition/);
    const outside = chibiCss.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}\n/g, '');
    expect(outside).toContain("[data-pose='welcome']");
    expect(outside).not.toMatch(/\{[^{}]*animation: chibi-(greet|twinkle)/);
  });

  it('given reduced motion, when "Salir" is pressed, then the two texts show just the same', async () => {
    preferReducedMotion(true);
    stubServer(true);
    vi.spyOn(api, 'POST').mockResolvedValue(answer(204));
    renderRoute('/preguntas-frecuentes', { motion: true });
    fireEvent.click(await screen.findByRole('button', { name: es.account.menu }));
    fireEvent.click(screen.getByRole('button', { name: es.account.signOut }));
    await pass(1);

    expect(text()).toBe(es.account.signingOut);
    expect(card()?.querySelector<HTMLElement>('.session-card-box')?.style.transform ?? '').not.toMatch(/translate|scale/);
    await pass(LEAVING_MIN_MS);
    expect(text()).toBe(es.account.goodbye);
  });
});
