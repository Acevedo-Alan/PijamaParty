import { randomUUID } from 'node:crypto';
import type { Browser, Page } from '@playwright/test';
import { STOREFRONT_URL } from '../stubs/settings.ts';
import { adminContext } from '../support/admin.ts';
import {
  accept,
  disable,
  firstAdministrator,
  invite,
  openPage,
  panelMenu,
  sendPassword,
  signIn,
} from '../support/administrators.ts';
import { expect, test } from '../support/fixtures.ts';

/**
 * T-E8-59 (UC-51, UC-04, UC-37): several administrators, end to end. Each test invites its own and disables it at the
 * end, which frees its place. They wait for the codes of the authenticator app and for the limit of sign-in attempts,
 * which run as in production.
 */
test.describe.configure({ timeout: 300_000 });

function somebody(name: string): { name: string; email: string } {
  const id = randomUUID().slice(0, 6);
  return { name: `${name} ${id}`, email: `${name.toLowerCase()}.${id}@example.com` };
}

async function ownerPage(browser: Browser): Promise<Page> {
  return (await adminContext(browser)).newPage();
}

/** UC-05, from the page: a change that "Actividad" records. */
async function createCategory(page: Page, name: string): Promise<void> {
  await page.goto('/admin/categorias');
  await page.getByLabel('Nueva categoría').fill(name);
  await page.getByRole('button', { name: 'Crear' }).click();
  await expect(page.getByText(name).first()).toBeVisible();
}

test('an invited administrator opens the link, chooses a password, enrolls its app and enters; the link works once', async ({ browser }) => {
  const owner = await ownerPage(browser);
  const { name, email } = somebody('Socia');

  const link = await invite(owner, name, email);

  // The token travels in the fragment, which no server receives, and leaves the address bar at once.
  expect(link).toMatch(new RegExp(`^${STOREFRONT_URL}/admin/invitacion#[\\w-]{40,}$`));
  const { page, who } = await accept(browser, link, name, email);
  await page.goto('/admin/administradores');
  await expect(page.getByRole('listitem').filter({ hasText: email })).toContainText('(vos)');

  const again = await openPage(browser, link);
  await expect(again).toHaveURL(`${STOREFRONT_URL}/admin/invitacion`);
  await again.getByLabel('Contraseña', { exact: true }).fill('otra frase cualquiera');
  await again.getByRole('button', { name: 'Guardar contraseña' }).click();
  await expect(again.getByRole('alert')).toContainText('Este enlace no sirve');

  await disable(owner, who);
});

test('two administrators work at the same time, and the activity names who made each change', async ({ browser }) => {
  const owner = await ownerPage(browser);
  const { name, email } = somebody('Colega');
  const { page: partner, who } = await accept(browser, await invite(owner, name, email), name, email);
  const mine = `Categoría de la dueña ${randomUUID().slice(0, 6)}`;
  const theirs = `Categoría de la colega ${randomUUID().slice(0, 6)}`;

  await Promise.all([createCategory(owner, mine), createCategory(partner, theirs)]);

  for (const page of [owner, partner]) {
    await page.goto('/admin/actividad');
    await expect(page.locator('.admin-card').filter({ hasText: mine })).toContainText(`por ${firstAdministrator().name}`);
    await expect(page.locator('.admin-card').filter({ hasText: theirs })).toContainText(`por ${name}`);
  }

  await disable(owner, who);
});

test('with one administrator locked, the other signs in and works', async ({ browser }) => {
  const owner = await ownerPage(browser);
  const { name, email } = somebody('Bloqueada');
  const { who } = await accept(browser, await invite(owner, name, email), name, email);

  const attempt = await openPage(browser, '/admin/ingresar');
  for (let failure = 1; failure <= 5; failure++) {
    const answered = attempt.waitForResponse((response) => response.url().endsWith('/api/admin/auth/login'));
    await sendPassword(attempt, email, `no es la frase ${String(failure)}`);
    expect((await answered).status()).not.toBe(429);
  }
  await sendPassword(attempt, email, who.password);
  await expect(attempt.getByText(/La cuenta está bloqueada por seguridad hasta las/)).toBeVisible();

  const page = await signIn(browser, firstAdministrator());
  await createCategory(page, `Con la otra bloqueada ${randomUUID().slice(0, 6)}`);

  await disable(owner, who);
});

test('a disabled administrator loses its open session and cannot come back, and its name stays in the activity', async ({ browser }) => {
  const owner = await ownerPage(browser);
  const { name, email } = somebody('Saliente');
  const { page: leaving, who } = await accept(browser, await invite(owner, name, email), name, email);
  const category = `Antes de irse ${randomUUID().slice(0, 6)}`;
  await createCategory(leaving, category);

  await disable(owner, who);

  await leaving.goto('/admin/pedidos');
  await expect(leaving).toHaveURL(/\/admin\/ingresar/);
  await sendPassword(leaving, email, who.password);
  await expect(leaving.getByText('El email o la contraseña no son correctos.')).toBeVisible();

  await owner.goto('/admin/actividad');
  await expect(owner.locator('.admin-card').filter({ hasText: category })).toContainText(`por ${name}`);
});

test('the first administrator signs in as always: its email, its password and its app, with no enrollment', async ({ browser }) => {
  const page = await signIn(browser, firstAdministrator());

  await page.reload();
  await expect(panelMenu(page)).toBeVisible();
  await page.goto('/admin/pedidos');
  await expect(page.getByRole('heading', { level: 1, name: 'Pedidos' })).toBeVisible();
});
