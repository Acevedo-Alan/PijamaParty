import { readFileSync } from 'node:fs';
import { setTimeout as pause } from 'node:timers/promises';
import type { Browser, Locator, Page } from '@playwright/test';
import { ADMIN_EMAIL, ADMIN_PASSWORD } from '../stubs/settings.ts';
import { ADMIN_TOTP_SECRET } from './admin.ts';
import { emailsTo } from './backdoors.ts';
import { expect, newBuyerContext } from './fixtures.ts';
import { TOTP_PERIOD_SECONDS, totpCode } from './totp.ts';

/** UC-51 (T-E8-59): what the tests with several administrators do with the back office, always through its pages. */

const step = () => Math.floor(Date.now() / 1000 / TOTP_PERIOD_SECONDS);

/** The authenticator app of one administrator: every code once, as the back office refuses a used one. */
export class Authenticator {
  private readonly secret: string;
  private last: number;

  constructor(secret: string, last: number) {
    this.secret = secret;
    this.last = last;
  }

  async code(): Promise<string> {
    while (step() <= this.last) {
      await pause(500);
    }
    this.last = step();
    return totpCode(this.secret, new Date());
  }
}

export interface Administrator {
  name: string;
  email: string;
  password: string;
  authenticator: Authenticator;
}

let first: Administrator | undefined;

/** The one admin.setup.ts signed in, who may have used the code of this moment. */
export function firstAdministrator(): Administrator {
  first ??= {
    name: 'Administración E2E',
    email: ADMIN_EMAIL,
    password: ADMIN_PASSWORD,
    authenticator: new Authenticator(readFileSync(ADMIN_TOTP_SECRET, 'utf8').trim(), step()),
  };
  return first;
}

// The policy login-ip (application.yml): 5 attempts and one more every 12 seconds, shared by the password and the code.
// It starts nearly empty: the tests before this one may have used it.
const REFILL_MS = 12_500;
let attempts = 1;
let refilledAt = Date.now();

async function allowedAttempt(): Promise<void> {
  for (;;) {
    const refilled = Math.floor((Date.now() - refilledAt) / REFILL_MS);
    attempts = Math.min(5, attempts + refilled);
    refilledAt += refilled * REFILL_MS;
    if (attempts > 0) {
      attempts -= 1;
      return;
    }
    await pause(500);
  }
}

export async function openPage(browser: Browser, path: string): Promise<Page> {
  const page = await (await newBuyerContext(browser)).newPage();
  await page.goto(path);
  return page;
}

/** The first step of the sign-in; what comes next is for the test to look at. */
export async function sendPassword(page: Page, email: string, password: string): Promise<void> {
  await allowedAttempt();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Ingresar' }).click();
}

/** What only a signed-in page has on a phone: the button of the menu of the panel. */
export const panelMenu = (page: Page): Locator => page.getByRole('button', { name: 'Menú', exact: true });

/** UC-04: signs in with the password and the code of its app, in a browser of its own. */
export async function signIn(browser: Browser, who: Administrator): Promise<Page> {
  const page = await openPage(browser, '/admin/ingresar');
  await sendPassword(page, who.email, who.password);
  await page.getByLabel('Código de verificación').waitFor();
  await allowedAttempt();
  await page.getByLabel('Código de verificación').fill(await who.authenticator.code());
  await page.getByRole('button', { name: 'Verificar' }).click();
  await expect(panelMenu(page)).toBeVisible();
  return page;
}

/** The card of somebody in the list of administrators. */
export const memberCard = (page: Page, email: string): Locator => page.getByRole('listitem').filter({ hasText: email });

/** UC-51: invites from the page, and gives back the link of the email. */
export async function invite(owner: Page, name: string, email: string): Promise<string> {
  await owner.goto('/admin/administradores');
  await owner.getByLabel('Nombre').fill(name);
  await owner.getByLabel('Email').fill(email);
  await owner.getByLabel('Tu contraseña').fill(ADMIN_PASSWORD);
  await owner.getByLabel('Tu código de verificación').fill(await firstAdministrator().authenticator.code());
  await owner.getByRole('button', { name: 'Enviar invitación' }).click();
  await expect(owner.getByText(`Listo, le mandamos la invitación a ${email}.`)).toBeVisible();
  await expect(memberCard(owner, email)).toContainText('Invitación enviada');
  await expect.poll(async () => (await emailsTo(email)).length, { timeout: 30_000 }).toBe(1);
  const link = (await emailsTo(email))[0]!.links.find((href) => href.includes('/admin/invitacion'));
  if (link === undefined) {
    throw new Error('The email of the invitation has no link to its page');
  }
  return link;
}

/** UC-51 and UC-04: opens the link, chooses the password, enrolls the app and enters. */
export async function accept(browser: Browser, link: string, name: string, email: string): Promise<{ page: Page; who: Administrator }> {
  const password = `frase de ${name} para el panel`;
  const page = await openPage(browser, link);
  await page.getByLabel('Contraseña', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();
  await expect(page.getByText('Listo, guardamos tu contraseña.')).toBeVisible();
  await sendPassword(page, email, password);
  await expect(page.getByRole('heading', { name: 'Activá la verificación en dos pasos' })).toBeVisible();
  const authenticator = new Authenticator((await page.locator('.enrollment-secret').innerText()).replaceAll(' ', ''), 0);
  await allowedAttempt();
  await page.getByLabel('Código que muestra la app').fill(await authenticator.code());
  await page.getByRole('button', { name: 'Activar' }).click();
  await page.getByRole('checkbox', { name: 'Guardé los códigos en un lugar seguro' }).check();
  await page.getByRole('button', { name: 'Entrar al panel' }).click();
  await expect(panelMenu(page)).toBeVisible();
  return { page, who: { name, email, password, authenticator } };
}

/** UC-51: disables from the page; it also frees the place for the next test. */
export async function disable(owner: Page, who: { name: string; email: string }): Promise<void> {
  await owner.goto('/admin/administradores');
  await owner.getByRole('button', { name: `Desactivar a ${who.name}` }).click();
  const dialog = owner.getByRole('dialog', { name: `¿Desactivar a ${who.name}?` });
  await dialog.getByLabel('Tu contraseña').fill(ADMIN_PASSWORD);
  await dialog.getByLabel('Tu código de verificación').fill(await firstAdministrator().authenticator.code());
  await dialog.getByRole('button', { name: 'Desactivar' }).click();
  await expect(owner.getByText(`Listo, ${who.name} ya no puede entrar al panel.`)).toBeVisible();
  await expect(memberCard(owner, who.email)).toContainText('Desactivado');
}
