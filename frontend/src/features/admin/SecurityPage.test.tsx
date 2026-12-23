import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { formatTime } from '../../i18n/formatDate.ts';
import { connectionLost, problem, signedIn, stubApi } from '../../test/adminApi.ts';
import { answer } from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';

const messages = esAdmin.securityPage;
const CHANGE = 'PUT /api/admin/auth/password';

async function open(reply: unknown) {
  const api = stubApi({
    'GET /api/admin/auth/me': signedIn,
    'GET /api/admin/dashboard/counts': answer(500),
    [CHANGE]: reply,
  });
  const view = renderRoute('/admin/seguridad');
  await screen.findByRole('heading', { level: 1, name: esAdmin.security });
  return { ...api, ...view };
}

async function fill({ replacement = 'the new passphrase', repeated, code = '123456' }: {
  replacement?: string;
  repeated?: string;
  code?: string;
} = {}) {
  for (const [label, value] of [
    [messages.labels.current, 'the old passphrase'],
    [messages.labels.replacement, replacement],
    [messages.labels.repeated, repeated ?? replacement],
    [messages.labels.code, code],
  ] as const) {
    if (value !== '') {
      await userEvent.type(screen.getByLabelText(label), value);
    }
  }
  await userEvent.click(screen.getByRole('button', { name: messages.submit }));
}

describe('the administrator changes its password (UC-04, T-E1-25)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given the current password, a new one twice and a code, when it is sent, then it says it changed and empties the form', async () => {
    const { callsTo } = await open(answer(204));

    await fill();

    expect(await screen.findByText(messages.changed)).toHaveAttribute('role', 'status');
    expect(callsTo(CHANGE)).toHaveLength(1);
    expect(callsTo(CHANGE)[0]?.options.body).toEqual({
      currentPassword: 'the old passphrase',
      newPassword: 'the new passphrase',
      code: '123456',
    });
    for (const label of Object.values(messages.labels)) {
      expect(screen.getByLabelText(label)).toHaveValue('');
    }
  });

  it.each([
    ['a short new password', { replacement: 'eleven char' }, messages.labels.replacement, messages.tooShort],
    ['a new password over 72 bytes', { replacement: 'ñ'.repeat(37) }, messages.labels.replacement, messages.tooLong],
    ['two different new passwords', { repeated: 'another passphrase' }, messages.labels.repeated, messages.different],
    ['no code', { code: '' }, messages.labels.code, messages.missing.code],
  ])('given %s, when it is sent, then its field says why and nothing is requested', async (_case, values, label, error) => {
    const { callsTo } = await open(answer(204));

    await fill(values);

    const field = screen.getByLabelText(label);
    expect(field).toHaveAccessibleDescription(expect.stringContaining(error));
    expect(field).toBeInvalid();
    expect(field).toHaveFocus();
    expect(callsTo(CHANGE)).toHaveLength(0);
  });

  it.each([
    [403, 'WRONG_PASSWORD', messages.labels.current, messages.wrongPassword],
    [403, 'INVALID_CODE', messages.labels.code, messages.invalidCode],
    [422, 'PASSWORD_TOO_SHORT', messages.labels.replacement, messages.tooShort],
    [422, 'PASSWORD_TOO_LONG', messages.labels.replacement, messages.tooLong],
  ])('given a %i %s, when it is sent, then its field says so and stays focused', async (status, code, label, error) => {
    await open(problem(status, { problem: code }));

    await fill();

    await waitFor(() => {
      expect(screen.getByLabelText(label)).toHaveAccessibleDescription(expect.stringContaining(error));
    });
    expect(screen.getByLabelText(label)).toHaveFocus();
    expect(screen.queryByText(messages.changed)).toBeNull();
  });

  it('given a locked sign-in, too many attempts or no connection, when it is sent, then an alert says so', async () => {
    const until = '2026-12-23T18:15:00Z';
    await open([problem(423, { lockedUntil: until }), problem(429), connectionLost]);

    await fill();
    expect(await screen.findByRole('alert')).toHaveTextContent(messages.locked(formatTime(new Date(until))));

    for (const text of [messages.tooManyAttempts, messages.error]) {
      await userEvent.click(screen.getByRole('button', { name: messages.submit }));
      expect(await screen.findByText(text)).toHaveAttribute('role', 'alert');
    }
  });

  it('given an expired session, when it is sent, then it goes to the sign-in page', async () => {
    const { router } = await open(problem(401));

    await fill();

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/admin/ingresar');
    });
  });
});
