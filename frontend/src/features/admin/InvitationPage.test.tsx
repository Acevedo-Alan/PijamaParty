import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { connectionLost, problem, signedOut, stubApi } from '../../test/adminApi.ts';
import { answer } from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';

const messages = esAdmin.invitationPage;
const ACCEPT = 'POST /api/admin/auth/invitation';
const TOKEN = 't'.repeat(43);

function open(reply: unknown, path = `/admin/invitacion#${TOKEN}`) {
  const api = stubApi({ 'GET /api/admin/auth/me': signedOut, [ACCEPT]: reply });
  return { ...api, ...renderRoute(path) };
}

async function choose(password: string) {
  await userEvent.type(screen.getByLabelText(messages.password), password);
  await userEvent.click(screen.getByRole('button', { name: messages.submit }));
}

describe('the invitation of an administrator (UC-51)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given the link, when it opens, then the token leaves the address, and the page is private and tells nobody its address', async () => {
    const { router } = open(answer(204));

    await screen.findByRole('heading', { level: 1, name: messages.title });
    await waitFor(() => {
      expect(router.state.location.hash).toBe('');
    });
    expect(router.state.location.pathname).toBe('/admin/invitacion');
    expect(document.querySelector('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
    expect(document.querySelector('meta[name="referrer"]')).toHaveAttribute('content', 'no-referrer');
    expect(document.body.innerHTML).not.toContain(TOKEN);
  });

  it('given the link, when a password is chosen, then the token goes in the body and the sign-in page says what comes next', async () => {
    const { router, callsTo } = open(answer(204));

    await choose('a password of my own');

    expect(await screen.findByText(esAdmin.signIn.invited)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/ingresar');
    expect(callsTo(ACCEPT).map((call) => call.options)).toEqual([
      { body: { token: TOKEN, password: 'a password of my own' } },
    ]);
  });

  it.each([
    ['a short password', 'eleven char', esAdmin.securityPage.tooShort],
    ['one over 72 bytes', 'ñ'.repeat(37), esAdmin.securityPage.tooLong],
  ])('given %s, when it is sent, then the field says why and nothing is requested', async (_case, password, text) => {
    const { callsTo } = open(answer(204));

    await choose(password);

    expect(screen.getByLabelText(messages.password)).toHaveAccessibleDescription(expect.stringContaining(text));
    expect(callsTo(ACCEPT)).toHaveLength(0);
  });

  it('given a link that no longer works, when a password is sent, then it says so without the form', async () => {
    open(problem(410, { problem: 'INVALID_LINK' }));

    await choose('a password of my own');

    expect(await screen.findByText(messages.invalidLink)).toHaveAttribute('role', 'alert');
    expect(screen.queryByLabelText(messages.password)).not.toBeInTheDocument();
  });

  it('given no token in the address, when it opens, then it says the link does not work and asks nothing', () => {
    open(answer(204), '/admin/invitacion');

    expect(screen.getByText(messages.invalidLink)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: messages.submit })).not.toBeInTheDocument();
  });

  it.each([
    ['too many attempts', problem(429), esAdmin.signIn.tooManyAttempts],
    ['a lost connection', connectionLost(), messages.error],
  ])('given %s, when it is sent, then it says so and the form stays', async (_case, reply, text) => {
    open(reply);

    await choose('a password of my own');

    expect(await screen.findByText(text)).toHaveAttribute('role', 'alert');
    expect(screen.getByLabelText(messages.password)).toHaveValue('a password of my own');
  });
});
