import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { components } from '../../api/schema.d.ts';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { formatTime } from '../../i18n/formatDate.ts';
import { connectionLost, problem, signedIn, stubApi } from '../../test/adminApi.ts';
import { answer } from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';

type Row = components['schemas']['ListedAdministratorResponse'];

const messages = esAdmin.administratorsPage;
const LIST = 'GET /api/admin/administrators';
const INVITE = 'POST /api/admin/administrators';
const AGAIN = 'POST /api/admin/administrators/{id}/invitation';
const CANCEL = 'POST /api/admin/administrators/{id}/invitation/cancellation';
const DISABLE = 'POST /api/admin/administrators/{id}/deactivation';

const owner: Row = { id: 'admin-1', name: 'Dueña', email: 'owner@example.com', state: 'ACTIVE', you: true };
const partner: Row = { id: 'admin-2', name: 'Socia', email: 'socia@example.com', state: 'ACTIVE', you: false };
const invited: Row = { ...partner, state: 'INVITED' };
const disabled: Row = { ...partner, state: 'DISABLED' };

async function open(administrators: Row[], routes: Record<string, unknown> = {}) {
  const api = stubApi({
    'GET /api/admin/auth/me': signedIn,
    'GET /api/admin/dashboard/counts': answer(500),
    [LIST]: answer(200, { administrators, limit: 3 }),
    ...routes,
  });
  const view = renderRoute('/admin/administradores');
  await screen.findByText('owner@example.com');
  return { ...api, ...view };
}

async function confirmIn(container: HTMLElement, button: string) {
  await userEvent.type(within(container).getByLabelText(messages.yourPassword), 'the passphrase');
  await userEvent.type(within(container).getByLabelText(messages.yourCode), ' 123456 ');
  await userEvent.click(within(container).getByRole('button', { name: button }));
}

async function fillInvitation() {
  const form = screen.getByRole('button', { name: messages.invite }).closest('form') as HTMLFormElement;
  await userEvent.type(within(form).getByLabelText(messages.name), 'Socia');
  await userEvent.type(within(form).getByLabelText(messages.email), 'socia@example.com');
  await confirmIn(form, messages.invite);
  return form;
}

const confirmation = { currentPassword: 'the passphrase', code: '123456' };

describe('the administrators in the back office (UC-51)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given one in each state, when the page opens, then each has its state and its actions, and nobody disables itself', async () => {
    await open([owner, partner, { ...invited, id: 'admin-3', name: 'Tercera' }, { ...disabled, id: 'admin-4', name: 'Cuarta' }]);

    expect(screen.getByText(messages.places(3, 3))).toBeInTheDocument();
    const buttons = screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'));
    expect(buttons).toEqual(expect.arrayContaining([
      messages.actions.disable.label('Socia'),
      messages.actions.resend.label('Tercera'),
      messages.actions.cancel.label('Tercera'),
      messages.actions.inviteAgain.label('Cuarta'),
    ]));
    expect(buttons).not.toContain(messages.actions.disable.label('Dueña'));
    expect(screen.getByText(messages.you)).toBeInTheDocument();
    // No free place: words, not a form that would be refused.
    expect(screen.getByText(messages.full(3))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: messages.invite })).not.toBeInTheDocument();
  });

  it('given a name, an email, the password and a code, when it invites, then it says so, empties the form and reloads the list', async () => {
    const { callsTo } = await open([owner], {
      [LIST]: [answer(200, { administrators: [owner], limit: 3 }), answer(200, { administrators: [owner, invited], limit: 3 })],
      [INVITE]: answer(201, { id: 'admin-2' }),
    });

    const form = await fillInvitation();

    expect(await screen.findByText(messages.invited('socia@example.com'))).toHaveAttribute('role', 'status');
    expect(callsTo(INVITE)[0]?.options.body).toEqual({ name: 'Socia', email: 'socia@example.com', ...confirmation });
    expect(await screen.findByText(messages.states.INVITED)).toBeInTheDocument();
    for (const label of [messages.name, messages.email, messages.yourPassword, messages.yourCode]) {
      expect(within(form).getByLabelText(label)).toHaveValue('');
    }
  });

  it('given an empty form, when it is sent, then each field says what is missing and nothing is requested', async () => {
    const { callsTo } = await open([owner]);

    await userEvent.click(screen.getByRole('button', { name: messages.invite }));

    expect(screen.getByLabelText(messages.name)).toHaveFocus();
    expect(screen.getByLabelText(messages.email)).toHaveAccessibleDescription(messages.missingEmail);
    expect(screen.getByLabelText(messages.yourPassword)).toBeInvalid();
    expect(screen.getByLabelText(messages.yourCode)).toBeInvalid();
    expect(callsTo(INVITE)).toHaveLength(0);
  });

  it.each([
    [409, 'EMAIL_OF_A_CUSTOMER', messages.email],
    [409, 'EMAIL_OF_AN_ADMINISTRATOR', messages.email],
    [422, 'INVALID_EMAIL', messages.email],
    [422, 'INVALID_NAME', messages.name],
    [403, 'WRONG_PASSWORD', messages.yourPassword],
    [403, 'INVALID_CODE', messages.yourCode],
  ] as const)('given a %i %s, when it invites, then its field says why and keeps what was typed', async (status, code, label) => {
    await open([owner], { [INVITE]: problem(status, { problem: code }) });

    const form = await fillInvitation();

    const field = within(form).getByLabelText(label);
    await waitFor(() => {
      expect(field).toHaveAccessibleDescription(expect.stringContaining(messages.problems[code]));
    });
    expect(field).toHaveFocus();
    expect(within(form).getByLabelText(messages.email)).toHaveValue('socia@example.com');
  });

  const lockedUntil = '2026-12-30T18:30:00Z';
  it.each([
    ['the limit', problem(409, { problem: 'LIMIT_REACHED' }), messages.problems.LIMIT_REACHED],
    ['a lock', problem(423, { lockedUntil }), esAdmin.securityPage.locked(formatTime(new Date(lockedUntil)))],
    ['too many attempts', problem(429), esAdmin.securityPage.tooManyAttempts],
    ['a lost connection', connectionLost(), messages.error],
  ])('given %s, when it invites, then an alert says so', async (_case, reply, text) => {
    await open([owner], { [INVITE]: reply });

    await fillInvitation();

    expect(await screen.findByText(text)).toHaveAttribute('role', 'alert');
  });

  it.each([
    ['disable', partner, DISABLE],
    ['resend', invited, AGAIN],
    ['cancel', invited, CANCEL],
    ['inviteAgain', disabled, AGAIN],
  ] as const)('given %s, when it is confirmed with the password and a code, then it is sent and the page says what happened', async (action, member, route) => {
    const { callsTo } = await open([owner, member], { [route]: answer(204) });
    const text = messages.actions[action];

    await userEvent.click(screen.getByRole('button', { name: text.label('Socia') }));
    const dialog = screen.getByRole('dialog', { name: text.title('Socia') });
    expect(dialog).toHaveAccessibleDescription(text.explains);
    expect(within(dialog).getByLabelText(messages.yourPassword)).toHaveFocus();
    await confirmIn(dialog, text.button);

    expect(await screen.findByText(text.done({ name: 'Socia', email: 'socia@example.com' }))).toBeInTheDocument();
    expect(callsTo(route)).toEqual([
      expect.objectContaining({ options: { params: { path: { id: 'admin-2' } }, body: confirmation } }),
    ]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(callsTo(LIST)).toHaveLength(2);
  });

  it('given a wrong code, when it disables, then the question stays open with its reason, and "Volver" changes nothing', async () => {
    await open([owner, partner], { [DISABLE]: problem(403, { problem: 'INVALID_CODE' }) });
    const text = messages.actions.disable;
    await userEvent.click(screen.getByRole('button', { name: text.label('Socia') }));
    const dialog = screen.getByRole('dialog');

    await confirmIn(dialog, text.button);

    await waitFor(() => {
      expect(within(dialog).getByLabelText(messages.yourCode)).toHaveAccessibleDescription(
        expect.stringContaining(messages.problems.INVALID_CODE),
      );
    });
    await userEvent.click(within(dialog).getByRole('button', { name: messages.back }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getAllByText(messages.states.ACTIVE)).toHaveLength(2);
  });

  it('given an administrator disabled meanwhile, when it acts, then it goes to the sign-in page', async () => {
    const { router } = await open([owner, partner], { [DISABLE]: problem(401) });
    await userEvent.click(screen.getByRole('button', { name: messages.actions.disable.label('Socia') }));

    await confirmIn(screen.getByRole('dialog'), messages.actions.disable.button);

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/admin/ingresar');
    });
  });
});
