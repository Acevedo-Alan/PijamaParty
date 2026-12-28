import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api/client.ts';
import { es } from '../../i18n/es.ts';
import { formatTime } from '../../i18n/formatDate.ts';
import { cart, cartItem } from '../../test/cartApi.ts';
import { problem } from '../../test/adminApi.ts';
import { answer, NO_CART, withHeader } from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';
import { clearAdmin, markAdmin, maybeAdmin } from '../admin/adminHint.ts';

const TOKEN = 'A'.repeat(42) + '1';
const ANA = { id: '00000000-0000-0000-0000-000000000001', email: 'ana@example.com', name: 'Ana Pérez' };

/** Every GET of the storefront answers an empty cart; the header asks who is signed in. */
function stubStore(account?: unknown) {
  return vi.spyOn(api, 'GET').mockImplementation(withHeader(() => Promise.resolve(NO_CART), account));
}

function stubPost(...answers: unknown[]) {
  const queue = [...answers];
  return vi.spyOn(api, 'POST').mockImplementation((() =>
    Promise.resolve(queue.length > 1 ? queue.shift() : queue[0])) as never);
}

async function fillRegistration(name = 'Ana Pérez', email = 'ana@example.com', password = 'ocho1234') {
  await userEvent.type(screen.getByLabelText(es.account.register.name), name);
  await userEvent.type(screen.getByLabelText(es.account.email), email);
  await userEvent.type(screen.getByLabelText(es.account.password), password);
  await userEvent.click(screen.getByRole('button', { name: es.account.register.send }));
}

async function fillSignIn(email = 'ana@example.com', password = 'ocho1234') {
  await userEvent.type(screen.getByLabelText(es.account.email), email);
  await userEvent.type(screen.getByLabelText(es.account.password), password);
  await userEvent.click(screen.getByRole('button', { name: es.account.signIn.send }));
}

describe('customer registration, email verification and sign-in (UC-19, T-E4-02)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    clearAdmin();
  });

  it('given a visitor, when it registers, then it is told where the verification link went and is not signed in', async () => {
    stubStore();
    const post = stubPost(answer(201));
    renderRoute('/cuenta/registro');

    await fillRegistration();

    const done = await screen.findByRole('status');
    expect(done).toHaveTextContent(`${es.account.register.done}ana@example.com${es.account.register.doneHint}`);
    expect(done).toHaveFocus();
    expect(screen.getByRole('heading', { level: 1, name: es.account.register.doneTitle })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: es.account.register.backToStore })).toHaveAttribute('href', '/');
    expect(post).toHaveBeenCalledWith('/api/account/register', {
      body: { email: 'ana@example.com', password: 'ocho1234', name: 'Ana Pérez' },
    });
    expect(screen.getByRole('link', { name: es.account.signInLink })).toBeInTheDocument();
  });

  describe('sending the verification email again (T-E7-111)', () => {
    const register = es.account.register;

    afterEach(() => {
      vi.useRealTimers();
    });

    /** Registers and lets the 60 seconds of the first wait pass. */
    async function registered(...answers: unknown[]) {
      stubStore();
      const post = stubPost(answer(201), ...answers);
      const view = renderRoute('/cuenta/registro');
      vi.useFakeTimers({ shouldAdvanceTime: true });
      await fillRegistration();
      expect(await screen.findByRole('button', { name: /Reenviar en/ })).toBeDisabled();
      // First the effect that starts the countdown, which a busy computer can leave for after the button shows.
      await act(() => Promise.resolve());
      act(() => {
        vi.advanceTimersByTime(61_000);
      });
      return { post, view };
    }

    it('given the wait is over, when it is sent again, then it signs in once with that password, says so and drops it', async () => {
      const { post, view } = await registered(problem(403));

      await userEvent.click(screen.getByRole('button', { name: register.resend }));

      expect(await screen.findByText(register.resent('ana@example.com'))).toHaveAttribute('aria-live', 'polite');
      expect(post).toHaveBeenLastCalledWith('/api/account/login', {
        body: { email: 'ana@example.com', password: 'ocho1234' },
      });
      // Used up: from here on another email needs signing in by hand.
      expect(screen.queryByRole('button', { name: register.resend })).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: register.resendBySigningIn })).toHaveAttribute('href', '/cuenta/ingresar');
      for (const storage of [localStorage, sessionStorage]) {
        expect(Object.values(storage).join()).not.toContain('ocho1234');
      }
      expect(JSON.stringify(view.router.state.location)).not.toContain('ocho1234');
    });

    it('given too many attempts, when it is sent again, then it says so and waits another minute', async () => {
      await registered(problem(429));

      await userEvent.click(screen.getByRole('button', { name: register.resend }));

      expect(await screen.findByText(es.account.tooManyAttempts)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Reenviar en/ })).toBeDisabled();
    });

    it('given the email verified meanwhile, when it is sent again, then the customer goes to its account', async () => {
      const { view } = await registered(answer(200, { id: 'c-1', email: 'ana@example.com', name: 'Ana Pérez' }));

      await userEvent.click(screen.getByRole('button', { name: register.resend }));

      await vi.waitFor(() => {
        expect(view.router.state.location.pathname).toBe('/cuenta');
      });
    });

    it('given the page reloaded, when it opens, then the email still shows and signing in replaces the button', async () => {
      stubStore();
      renderRoute('/cuenta/registro', { state: { registeredEmail: 'ana@example.com' } });

      expect(await screen.findByText('ana@example.com')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: register.resendBySigningIn })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Reenviar/ })).not.toBeInTheDocument();
    });
  });

  it('given an email already registered, when someone registers with it, then it is refused and offered to sign in', async () => {
    stubStore();
    stubPost(answer(409, { problem: 'EMAIL_ALREADY_REGISTERED' }));
    const { router } = renderRoute('/cuenta/registro');

    await fillRegistration();

    const alert = await screen.findByRole('alert');
    await waitFor(() => {
      expect(alert).toHaveTextContent(es.account.register.emailTaken);
    });
    await userEvent.click(within(alert).getByRole('link', { name: es.account.register.emailTakenAction }));
    expect(router.state.location.pathname).toBe('/cuenta/ingresar');
  });

  it.each([
    ['PASSWORD_TOO_SHORT', es.account.register.passwordTooShort],
    ['PASSWORD_TOO_LONG', es.account.register.passwordTooLong],
    ['INVALID_EMAIL', es.account.register.invalidEmail],
    ['INVALID_NAME', es.account.register.invalidName],
  ])('given a %s answer, when registering, then the form stays and says why', async (problem, message) => {
    stubStore();
    stubPost(answer(422, { problem }));
    renderRoute('/cuenta/registro');

    await fillRegistration();

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(message);
    });
    expect(screen.getByRole('button', { name: es.account.register.send })).toBeEnabled();
  });

  it('given too many registrations from this IP, when registering, then it asks to wait (T-E4-10)', async () => {
    stubStore();
    stubPost(answer(429));
    renderRoute('/cuenta/registro');

    await fillRegistration();

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(es.account.tooManyAttempts);
    });
    expect(screen.getByRole('button', { name: es.account.register.send })).toBeEnabled();
  });

  it('given a verification link, when it opens, then the token is used once and the sign-in says the email is verified', async () => {
    stubStore();
    const post = stubPost(answer(204));
    const { router } = renderRoute(`/cuenta/verificar#${TOKEN}`);

    expect(await screen.findByText(es.account.signIn.verified)).toHaveAttribute('role', 'status');
    expect(router.state.location.pathname).toBe('/cuenta/ingresar');
    expect(router.state.location.hash).toBe('');
    expect(post).toHaveBeenCalledOnce();
    expect(post).toHaveBeenCalledWith('/api/account/verify-email', { body: { token: TOKEN } });
    expect(screen.getByLabelText(es.account.email)).toBeInTheDocument();
  });

  it('given a used or expired link, when it opens, then it is refused and offered to sign in for a new one', async () => {
    stubStore();
    stubPost(answer(410, { problem: 'INVALID_LINK' }));
    renderRoute(`/cuenta/verificar#${TOKEN}`);

    expect(await screen.findByRole('alert')).toHaveTextContent(es.account.verify.invalidLink);
    expect(screen.getByRole('link', { name: es.account.verify.signIn })).toHaveAttribute('href', '/cuenta/ingresar');
  });

  it('given a link without its token, when it opens, then it is refused without asking the server', async () => {
    stubStore();
    const post = stubPost(answer(204));
    renderRoute('/cuenta/verificar');

    expect(await screen.findByRole('alert')).toHaveTextContent(es.account.verify.invalidLink);
    expect(post).not.toHaveBeenCalled();
  });

  it('given a verified customer, when it signs in, then it goes to the shop and the header greets it', async () => {
    stubStore();
    const post = stubPost(answer(200, ANA));
    const { router } = renderRoute('/cuenta/ingresar');

    await fillSignIn();

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    expect(post).toHaveBeenCalledWith('/api/account/login', {
      body: { email: 'ana@example.com', password: 'ocho1234' },
    });
    await userEvent.click(await screen.findByRole('button', { name: es.account.menu }));
    expect(await screen.findByText(es.account.greeting('Ana'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: es.account.signOut })).toBeInTheDocument();
  });

  it.each([
    ['/checkout', '/checkout'],
    ['//evil.example/checkout', '/'],
    ['/\\evil.example', '/'],
    ['https://evil.example/checkout', '/'],
  ])('given a sign-in link back to %j (T-E7-10), when the customer signs in, then it goes to %j', async (back, to) => {
    stubStore();
    stubPost(answer(200, ANA));
    const { router } = renderRoute(`/cuenta/ingresar?${new URLSearchParams({ volver: back }).toString()}`);

    await fillSignIn();

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(to);
    });
  });

  it('given a guest cart, when the customer signs in, then the header shows the account cart it joined (T-E4-04)', async () => {
    let signedIn = false;
    vi.spyOn(api, 'GET').mockImplementation(withHeader((path) =>
      Promise.resolve(path === '/api/cart' ? cart([cartItem({ quantity: signedIn ? 3 : 1 })]) : NO_CART)));
    vi.spyOn(api, 'POST').mockImplementation((() => {
      signedIn = true;
      return Promise.resolve(answer(200, ANA));
    }) as never);
    renderRoute('/cuenta/ingresar');
    expect(await screen.findByRole('button', { name: es.cart.open(1) })).toBeInTheDocument();

    await fillSignIn();

    expect(await screen.findByRole('button', { name: es.cart.open(3) })).toBeInTheDocument();
  });

  it.each([
    [401, undefined, es.account.signIn.invalidCredentials],
    [403, { problem: 'EMAIL_NOT_VERIFIED' }, es.account.signIn.emailNotVerified],
    [429, undefined, es.account.tooManyAttempts],
  ])('given a %i answer, when signing in, then it stays and says why', async (status, body, message) => {
    stubStore();
    stubPost(answer(status, body));
    const { router } = renderRoute('/cuenta/ingresar');

    await fillSignIn();

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(message);
    });
    expect(router.state.location.pathname).toBe('/cuenta/ingresar');
    expect(screen.getByLabelText(es.account.password)).toHaveValue('');
  });

  it('given the back office open in this browser, when the sign-in page opens, then it says so and links to it instead of the form (T-E1-25)', async () => {
    markAdmin();
    const get = vi.spyOn(api, 'GET').mockImplementation(withHeader((path) =>
      Promise.resolve(path === '/api/admin/auth/me' ? answer(200, { id: 'a1', name: 'Dueña' }) : NO_CART)));
    renderRoute('/cuenta');

    expect(await screen.findByRole('heading', { level: 1, name: es.account.signIn.backOffice.title })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: es.account.signIn.backOffice.open })).toHaveAttribute('href', '/admin');
    expect(screen.getByRole('link', { name: es.account.signIn.backOffice.password })).toHaveAttribute('href', '/admin/seguridad');
    expect(screen.queryByLabelText(es.account.password)).toBeNull();
    expect(get).toHaveBeenCalledWith('/api/admin/auth/me', expect.anything());
  });

  it('given a browser whose back-office session ended, when the sign-in page opens, then the form stays and the hint goes (T-E1-25)', async () => {
    markAdmin();
    vi.spyOn(api, 'GET').mockImplementation(withHeader((path) =>
      Promise.resolve(path === '/api/admin/auth/me' ? answer(401) : NO_CART)));
    renderRoute('/cuenta/ingresar');

    await waitFor(() => {
      expect(maybeAdmin()).toBe(false);
    });
    expect(screen.getByLabelText(es.account.password)).toBeInTheDocument();
  });

  it('given a visitor who never opened the back office, when the sign-in page opens, then nothing asks for an administrator (T-E1-25)', async () => {
    const get = stubStore();
    renderRoute('/cuenta/ingresar');

    expect(await screen.findByLabelText(es.account.password)).toBeInTheDocument();
    expect(get).not.toHaveBeenCalledWith('/api/admin/auth/me', expect.anything());
  });

  it('given a locked account, when signing in, then it says until when', async () => {
    const until = '2026-10-16T18:15:00Z';
    stubStore();
    stubPost(answer(423, { lockedUntil: until }));
    renderRoute('/cuenta/ingresar');

    await fillSignIn();

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(es.account.signIn.locked(formatTime(new Date(until))));
    });
  });

  it('given a sign-in on its way, when it waits, then "Ingresando…" is marked pending, for the rose sweep, and stops when it answers (T-E7-69)', async () => {
    stubStore();
    let reply: (value: unknown) => void = () => undefined;
    vi.spyOn(api, 'POST').mockImplementation((() =>
      new Promise((resolve) => {
        reply = resolve;
      })) as never);
    renderRoute('/cuenta/ingresar');

    await fillSignIn();

    const button = await screen.findByRole('button', { name: es.account.signIn.sending });
    expect(button).toHaveAttribute('data-pending');
    reply(answer(401));
    expect(await screen.findByRole('button', { name: es.account.signIn.send })).not.toHaveAttribute('data-pending');
  });

  it('given a signed-in customer, when it signs out, then the header offers to sign in again', async () => {
    stubStore(answer(200, ANA));
    const post = stubPost(answer(204));
    renderRoute('/');

    await userEvent.click(await screen.findByRole('button', { name: es.account.menu }));
    await userEvent.click(await screen.findByRole('button', { name: es.account.signOut }));

    expect(await screen.findByRole('link', { name: es.account.signInLink })).toHaveAttribute('href', '/cuenta/ingresar');
    expect(post).toHaveBeenCalledWith('/api/account/logout');
    expect(screen.queryByText(es.account.greeting('Ana'))).not.toBeInTheDocument();
  });

  it('given a signed-in customer, when "Salir" is pressed, then while the request goes it says "Cerrando sesión…" and the other links stop answering (T-E7-66)', async () => {
    stubStore(answer(200, ANA));
    let answerLogout: (value: unknown) => void = () => undefined;
    vi.spyOn(api, 'POST').mockImplementation((() =>
      new Promise((resolve) => {
        answerLogout = resolve;
      })) as never);
    renderRoute('/');

    await userEvent.click(await screen.findByRole('button', { name: es.account.menu }));
    await userEvent.click(await screen.findByRole('button', { name: es.account.signOut }));

    const exit = await screen.findByRole('button', { name: es.account.signingOut });
    expect(exit).toHaveAttribute('aria-disabled', 'true');
    expect(exit).toHaveFocus();
    expect(screen.getByRole('link', { name: es.account.area.orders }).closest('li')).toHaveAttribute('inert');
    expect(exit.closest('li')).not.toHaveAttribute('inert');
    expect(exit.closest('ul')).toHaveAttribute('data-signing-out');

    answerLogout(answer(204));

    expect(await screen.findByRole('link', { name: es.account.signInLink })).toBeInTheDocument();
  });

  it('given a signed-in customer, when it signs out, then the goodbye shows under the header and can be closed (T-E7-66)', async () => {
    stubStore(answer(200, ANA));
    stubPost(answer(204));
    const { router } = renderRoute('/preguntas-frecuentes');

    await userEvent.click(await screen.findByRole('button', { name: es.account.menu }));
    await userEvent.click(await screen.findByRole('button', { name: es.account.signOut }));

    const notice = await screen.findByText(es.account.signedOutNotice);
    expect(notice).toHaveAttribute('data-kaomoji', es.kaomoji.bye);
    expect(notice.closest('header')).not.toBeNull();
    expect(router.state.location.pathname).toBe('/preguntas-frecuentes');

    await userEvent.click(screen.getByRole('button', { name: es.account.closeNotice }));
    await waitFor(() => {
      expect(screen.queryByText(es.account.signedOutNotice)).not.toBeInTheDocument();
    });
  });
});

describe('signed in, it shows (T-E7-72)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  it('given a signed-in customer named "Ana Pérez", when the header shows, then its account button shows "AP" instead of the icon', async () => {
    stubStore(answer(200, ANA));
    renderRoute('/preguntas-frecuentes');

    const button = await screen.findByRole('button', { name: es.account.menu });
    expect(button).toHaveTextContent('AP');
    expect(button.querySelector('.account-icon-initials')).toHaveAttribute('aria-hidden', 'true');
    expect(button.querySelector('svg')).toBeNull();
    expect(button).toHaveAttribute('data-initials');
  });

  it('given a password sign-in, when it succeeds, then the welcome drops in under the header of the page it goes back to', async () => {
    stubStore();
    stubPost(answer(200, ANA));
    const { router } = renderRoute('/cuenta/ingresar');

    await fillSignIn();

    const notice = await screen.findByText(es.account.welcomeNotice('Ana'));
    expect(notice).toHaveAttribute('data-kaomoji', es.kaomoji.welcome);
    expect(notice.closest('header')).not.toBeNull();
    expect(notice.closest('[role="status"]')).not.toBeNull();
    expect(router.state.location.pathname).toBe('/');

    await userEvent.click(screen.getByRole('button', { name: es.account.closeNotice }));
    await waitFor(() => {
      expect(screen.queryByText(es.account.welcomeNotice('Ana'))).not.toBeInTheDocument();
    });
  });

  it('given "Continuar con …" pressed, when the store comes back signed in, then the welcome shows once', async () => {
    sessionStorage.setItem('pijamaparty.welcome-after-provider', '');
    stubStore(answer(200, ANA));
    renderRoute('/');

    expect(await screen.findByText(es.account.welcomeNotice('Ana'))).toBeInTheDocument();
    expect(sessionStorage.getItem('pijamaparty.welcome-after-provider')).toBeNull();
  });

  it('given "Continuar con …" pressed, when the store comes back signed out, then no welcome shows and the mark goes', async () => {
    sessionStorage.setItem('pijamaparty.welcome-after-provider', '');
    stubStore();
    renderRoute('/cuenta/ingresar?social=cancelled');

    await screen.findByRole('link', { name: es.account.signInLink });
    await waitFor(() => {
      expect(sessionStorage.getItem('pijamaparty.welcome-after-provider')).toBeNull();
    });
    expect(screen.queryByText(/Ya ingresaste/)).not.toBeInTheDocument();
  });

  it('given a signed-in visit without a provider mark, when a page opens, then there is no welcome', async () => {
    stubStore(answer(200, ANA));
    renderRoute('/');

    await screen.findByRole('button', { name: es.account.menu });
    expect(screen.queryByText(/Ya ingresaste/)).not.toBeInTheDocument();
  });
});

describe('sign-in and registration cards (UC-19, T-E7-23)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given the sign-in page with an empty email, when "Ingresar" is pressed, then no request is sent and the email says what is missing and has the focus', async () => {
    stubStore();
    const post = stubPost(answer(200, ANA));
    renderRoute('/cuenta/ingresar');

    await userEvent.type(await screen.findByLabelText(es.account.password), 'ocho1234');
    await userEvent.click(screen.getByRole('button', { name: es.account.signIn.send }));

    const email = screen.getByLabelText(es.account.email);
    expect(email).toHaveFocus();
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveAccessibleDescription(es.account.missing.email);
    expect(screen.queryByText(es.account.missing.password)).not.toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();

    await userEvent.type(email, 'a');

    expect(email).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByText(es.account.missing.email)).not.toBeInTheDocument();
  });

  it('given an empty registration, when it is sent, then every field says what is missing and the name has the focus', async () => {
    stubStore();
    const post = stubPost(answer(201));
    renderRoute('/cuenta/registro');

    await userEvent.click(await screen.findByRole('button', { name: es.account.register.send }));

    expect(screen.getByLabelText(es.account.register.name)).toHaveFocus();
    expect(screen.getByText(es.account.missing.name)).toBeInTheDocument();
    expect(screen.getByText(es.account.missing.email)).toBeInTheDocument();
    expect(screen.getByLabelText(es.account.password)).toHaveAccessibleDescription(
      `${es.account.register.passwordHint} ${es.account.missing.password}`,
    );
    expect(post).not.toHaveBeenCalled();
  });

  it('given a typed password, when "Mostrar contraseña" is pressed, then the password shows as text; pressed again, it hides', async () => {
    stubStore();
    renderRoute('/cuenta/ingresar');
    const password = await screen.findByLabelText(es.account.password);
    await userEvent.type(password, 'ocho1234');
    const toggle = screen.getByRole('button', { name: es.account.showPassword });

    await userEvent.click(toggle);

    expect(password).toHaveAttribute('type', 'text');
    expect(toggle).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(toggle);

    expect(password).toHaveAttribute('type', 'password');
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
  });

  it('given the sign-in page, when it opens, then "Crear cuenta" links to the registration page', async () => {
    stubStore();
    renderRoute('/cuenta/ingresar');

    expect(await screen.findByRole('link', { name: es.account.registerLink })).toHaveAttribute('href', '/cuenta/registro');
  });

  it('given the recovery page with an empty email, when it is sent, then no request is sent and the email says what is missing and has the focus', async () => {
    stubStore();
    const post = stubPost(answer(204));
    renderRoute('/cuenta/recuperar');

    await userEvent.click(await screen.findByRole('button', { name: es.account.recover.send }));

    const email = screen.getByLabelText(es.account.email);
    expect(email).toHaveFocus();
    expect(email).toHaveAccessibleDescription(es.account.missing.email);
    expect(post).not.toHaveBeenCalled();
  });

  it('given the reset page with an empty password, when it is sent, then no request is sent and the password says what is missing and has the focus', async () => {
    stubStore();
    const post = stubPost(answer(204));
    renderRoute(`/cuenta/restablecer#${TOKEN}`);

    await userEvent.click(await screen.findByRole('button', { name: es.account.reset.send }));

    const password = screen.getByLabelText(es.account.reset.newPassword);
    expect(password).toHaveFocus();
    expect(password).toHaveAccessibleDescription(`${es.account.reset.passwordHint} ${es.account.missing.password}`);
    expect(post).not.toHaveBeenCalled();
  });
});

describe('password recovery and reset (UC-19, T-E4-03)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given the sign-in page, when the customer forgot its password, then it reaches the recovery page', async () => {
    stubStore();
    const { router } = renderRoute('/cuenta/ingresar');

    await userEvent.click(await screen.findByRole('link', { name: es.account.signIn.forgotPassword }));

    expect(router.state.location.pathname).toBe('/cuenta/recuperar');
  });

  it('given any email, when a link is asked for, then the page answers the same and does not say whether it has an account', async () => {
    stubStore();
    const post = stubPost(answer(204));
    renderRoute('/cuenta/recuperar');

    await userEvent.type(await screen.findByLabelText(es.account.email), 'ana@example.com');
    await userEvent.click(screen.getByRole('button', { name: es.account.recover.send }));

    const done = await screen.findByRole('status');
    expect(done).toHaveTextContent(es.account.recover.done('ana@example.com'));
    expect(done).toHaveFocus();
    expect(post).toHaveBeenCalledWith('/api/account/password-recovery', { body: { email: 'ana@example.com' } });
  });

  it('given too many requests, when a link is asked for, then it asks to wait', async () => {
    stubStore();
    stubPost(answer(429));
    renderRoute('/cuenta/recuperar');

    await userEvent.type(await screen.findByLabelText(es.account.email), 'ana@example.com');
    await userEvent.click(screen.getByRole('button', { name: es.account.recover.send }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(es.account.tooManyAttempts);
    });
  });

  it('given a reset link, when a new password is saved, then the sign-in says the password changed', async () => {
    stubStore();
    const post = stubPost(answer(204));
    const { router } = renderRoute(`/cuenta/restablecer#${TOKEN}`);

    await userEvent.type(await screen.findByLabelText(es.account.reset.newPassword), 'nueva-clave');
    await userEvent.click(screen.getByRole('button', { name: es.account.reset.send }));

    expect(await screen.findByText(es.account.signIn.passwordReset)).toHaveAttribute('role', 'status');
    expect(router.state.location.pathname).toBe('/cuenta/ingresar');
    expect(router.state.location.hash).toBe('');
    expect(post).toHaveBeenCalledWith('/api/account/password-reset', {
      body: { token: TOKEN, password: 'nueva-clave' },
    });
  });

  it('given a too short password, when it is saved, then the form says why and stays', async () => {
    stubStore();
    stubPost(answer(422, { problem: 'PASSWORD_TOO_SHORT' }));
    renderRoute(`/cuenta/restablecer#${TOKEN}`);

    await userEvent.type(await screen.findByLabelText(es.account.reset.newPassword), 'siete77');
    await userEvent.click(screen.getByRole('button', { name: es.account.reset.send }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(es.account.reset.passwordTooShort);
    });
    expect(screen.getByLabelText(es.account.reset.newPassword)).toBeInTheDocument();
  });

  it('given a used or expired link, when the password is saved, then it is refused and offered a new link', async () => {
    stubStore();
    stubPost(answer(410, { problem: 'INVALID_LINK' }));
    renderRoute(`/cuenta/restablecer#${TOKEN}`);

    await userEvent.type(await screen.findByLabelText(es.account.reset.newPassword), 'nueva-clave');
    await userEvent.click(screen.getByRole('button', { name: es.account.reset.send }));

    expect(await screen.findByRole('alert')).toHaveTextContent(es.account.reset.invalidLink);
    expect(screen.getByRole('link', { name: es.account.reset.newLink })).toHaveAttribute('href', '/cuenta/recuperar');
  });

  it('given a link without its token, when it opens, then it offers a new link without asking the server', async () => {
    stubStore();
    const post = stubPost(answer(204));
    renderRoute('/cuenta/restablecer');

    expect(await screen.findByRole('alert')).toHaveTextContent(es.account.reset.invalidLink);
    expect(post).not.toHaveBeenCalled();
  });
});
