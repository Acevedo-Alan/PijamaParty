import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { AdminApi, adminContext, type ProductForSale } from '../support/admin.ts';
import { expect, test } from '../support/fixtures.ts';
import { addToCart, buyAsGuest, newBuyer, registerAndSignIn } from '../support/storefront.ts';

/**
 * T-E7-151, T-E7-152 (UC-19, UC-22, UC-31): signing in, the account area and signing out against the real session: the
 * card of the session, one state for an order on every page, and nothing of the account left behind.
 *
 * One account for the three tests: the store takes few registrations and sign-ins per IP (RNF-22), which the whole
 * suite shares.
 */

let product: ProductForSale;
const buyer = newBuyer();
const password = `clave-${randomUUID().slice(0, 8)}`;

test.beforeAll(async ({ browser }) => {
  const admin = await AdminApi.open(await adminContext(browser));
  await admin.setShippingCost('SANTA_FE', 500_000);
  product = await admin.createProductForSale({
    name: 'Pijama Luna',
    sizes: ['M'],
    colors: ['Rosa'],
    priceCents: 2_000_000,
    stock: 5,
  });
  const page = await browser.newPage();
  await registerAndSignIn(page, buyer, password);
  await page.close();
});

const card = (page: Page) => page.locator('.session-card');

async function signIn(page: Page, volver: string): Promise<void> {
  await page.goto(`/cuenta/ingresar?volver=${encodeURIComponent(volver)}`);
  await fillSignIn(page);
}

async function fillSignIn(page: Page): Promise<void> {
  await page.getByLabel('Email').fill(buyer.email);
  await page.getByRole('textbox', { name: 'Contraseña' }).fill(password);
  await page.getByRole('button', { name: 'Ingresar' }).click();
}

async function signOutFromMenu(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Abrir menú' }).click();
  await page.getByRole('dialog', { name: 'Menú' }).getByRole('button', { name: 'Salir' }).click();
}

test('a customer sees its order the same on every page of the account, signs out and comes back to where it was', async ({
  page,
}) => {
  await signIn(page, '/preguntas-frecuentes');
  await expect(page).toHaveURL(/\/preguntas-frecuentes$/);
  const number = await buyAsGuest(page, product, product.variants[0]!, buyer);
  const badge = page.locator('.order-badge');

  await page.goto('/cuenta');
  await expect(badge).toHaveText(['Pagado']);
  await page.goto('/cuenta/pedidos');
  await expect(badge).toHaveText(['Pagado']);
  await page.getByRole('link', { name: `Ver detalle · Pedido #${String(number)}` }).click();
  await expect(page.getByRole('heading', { level: 1, name: `Pedido #${String(number)}` })).toBeVisible();
  await expect(page).toHaveTitle(`Pedido #${String(number)} · Pijama Party`);
  await expect(badge).toHaveText(['Pagado']);
  const detail = new URL(page.url()).pathname;

  // The phone menu leads to the account in one step, and says how the order is.
  await page.getByRole('button', { name: 'Abrir menú' }).click();
  await page.getByRole('link', { name: `Hola, María Pedido #${String(number)} · Pagado` }).click();
  await expect(page).toHaveURL(/\/cuenta$/);
  await expect(page.getByRole('dialog', { name: 'Menú' })).toBeHidden();

  await signOutFromMenu(page);
  await expect(card(page)).toContainText('¡Hasta pronto!');
  await expect(page).toHaveURL(/:\d+\/$/);
  await expect(card(page)).toBeHidden();

  // Nothing is left, and signing in comes back to the page asked for.
  await page.goto(detail);
  await expect(page).toHaveURL(/\/cuenta\/ingresar\?volver=/);
  await expect(page.getByText(`Pedido #${String(number)}`)).toHaveCount(0);
  await fillSignIn(page);
  await expect(card(page)).toContainText('¡Hola, María! Ya ingresaste.');
  await expect(page).toHaveURL(new RegExp(`${detail}$`));
  await expect(card(page)).toBeHidden();
  await page.reload();
  await expect(badge).toHaveText(['Pagado']);
  await expect(card(page)).toHaveCount(0);
});

test('when the session cannot be ended the customer stays in and can try again', async ({ page }) => {
  await signIn(page, '/preguntas-frecuentes');
  await page.getByRole('button', { name: 'Cerrar aviso' }).click();
  await expect(card(page)).toBeHidden();
  await page.route('**/api/account/logout', (route) => route.abort());

  await signOutFromMenu(page);

  await expect(card(page)).toContainText('No pudimos cerrar tu sesión. Probá de nuevo.');
  await expect(page.getByRole('button', { name: 'Mi cuenta' })).toBeVisible();

  await page.unroute('**/api/account/logout');
  await card(page).getByRole('button', { name: 'Reintentar' }).click();

  await expect(card(page)).toContainText('¡Hasta pronto!');
  await expect(page.getByRole('banner').getByRole('link', { name: 'Ingresar' })).toBeVisible();
});

test('signing in on the way to the checkout shows nothing over it', async ({ page }) => {
  await addToCart(page, product, product.variants[0]!);
  await signIn(page, '/checkout');

  await expect(page).toHaveURL(/\/checkout$/);
  await expect(page.getByRole('heading', { name: 'Finalizar compra' })).toBeVisible();
  await expect(card(page)).toHaveCount(0);
});
