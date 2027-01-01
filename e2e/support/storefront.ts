import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import type { ProductForSale, Variant } from './admin.ts';
import type { CardRefusal } from '../stubs/settings.ts';
import { emailsTo } from './backdoors.ts';

/** The storefront steps a buyer takes, through the UI and its Spanish texts (frontend/src/i18n/es.ts). */

export interface Buyer {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  nationalId: string;
  street: string;
  number: string;
  city: string;
  province: string;
  postalCode: string;
}

/** A guest in Santa Fe with a unique email, so the emails each test counts are its own. */
export function newBuyer(): Buyer {
  return {
    firstName: 'María José',
    lastName: 'Pérez',
    email: `ana.${randomUUID().slice(0, 8)}@pijamaparty.test`,
    phone: '3424567890',
    nationalId: '30123456',
    street: 'San Martín',
    number: '1234',
    city: 'Santa Fe',
    province: 'Santa Fe',
    postalCode: '3000',
  };
}

/**
 * Picks an option of the product page as a shopper does, on its label: the radio itself is a dot under the swatch or
 * the size button (E7), which on a computer covers it.
 */
async function pickOption(page: Page, group: 'Talle' | 'Color', name: string): Promise<void> {
  const options = page.getByRole('group', { name: group });
  const radio = page.getByRole('radio', { name, exact: true });
  await options.locator('label').filter({ has: radio }).click();
  await expect(options.getByRole('radio', { name, exact: true })).toBeChecked();
}

/** The store of these tests has no contact data of its own: here it answers with a WhatsApp number (UC-36). */
export async function withWhatsApp(page: Page): Promise<void> {
  await page.route('**/api/store/contact', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...((await response.json()) as object), whatsAppNumber: '5493424000000' } });
  });
}

/** UC-03, UC-08: picks the variant on the product page and adds it; the cart panel opens to confirm. */
export async function addToCart(page: Page, product: ProductForSale, variant: Variant): Promise<void> {
  await page.goto(`/producto/${product.slug}`);
  // A single size is a label, already picked (T-E7-126).
  if (new Set(product.variants.map(({ size }) => size)).size > 1) {
    await pickOption(page, 'Talle', variant.size);
  }
  // With one color there is nothing to pick (T-E1-31).
  if (new Set(product.variants.map(({ color }) => color)).size > 1) {
    await pickOption(page, 'Color', variant.color);
  }
  await page.getByRole('button', { name: 'Agregar al carrito' }).click();
  await expect(page.getByRole('dialog', { name: 'Mi carrito' })).toBeVisible();
}

/** UC-13: from the open cart panel through the three steps, up to "Confirmar y pagar" (not clicked). */
export async function fillCheckout(page: Page, buyer: Buyer): Promise<void> {
  await page.getByRole('button', { name: 'Iniciar compra' }).click();
  await expect(page.getByRole('heading', { name: 'Finalizar compra' })).toBeVisible();
  // The cart panel slides out over the checkout and stays a modal dialog until it closes: until then the page behind
  // is inert and what is typed into it is lost (E7 motion, PanelDialog).
  await expect(page.getByRole('dialog', { name: 'Mi carrito' })).toBeHidden();

  await page.getByLabel('Nombre', { exact: true }).fill(buyer.firstName);
  await page.getByLabel('Apellido', { exact: true }).fill(buyer.lastName);
  await page.getByLabel('Email').fill(buyer.email);
  await page.getByLabel('Teléfono').fill(buyer.phone);
  await page.getByLabel('DNI').fill(buyer.nationalId);
  await page.getByLabel('Calle').fill(buyer.street);
  await page.getByLabel('Número').fill(buyer.number);
  await page.getByLabel('Ciudad').fill(buyer.city);
  await page.getByRole('combobox', { name: 'Provincia' }).click();
  await page.getByRole('option', { name: buyer.province, exact: true }).click();
  // On a phone the options are a modal sheet: what is typed before it closes is lost, as with the cart's panel.
  await expect(page.getByRole('listbox', { name: 'Provincia' })).toBeHidden();
  await page.getByLabel('Código postal').fill(buyer.postalCode);
  // The step goes on only once the server quoted the shipping of the province; until then the button does nothing.
  await expect(async () => {
    await page.getByRole('button', { name: 'Continuar al pago' }).click();
    await expect(page.getByRole('heading', { name: 'Medio de pago' })).toBeVisible({ timeout: 1_000 });
  }).toPass();

  await page.getByRole('radio', { name: /MercadoPago/ }).check();
  await page.getByRole('button', { name: 'Revisar compra' }).click();

  await expect(page.getByRole('heading', { name: 'Revisá tu compra' })).toBeVisible();
  await page.getByRole('checkbox', { name: /Acepto los términos/ }).check();
}

/** Confirms the order and waits for the card form on the order's page, without leaving the store (T-E3-29). */
export async function confirmAndGoToPayment(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Confirmar y pagar' }).click();
  await expect(page).toHaveURL(/\/pedido\//);
  await expect(page.getByRole('heading', { name: 'Pagá con tarjeta de crédito o débito' })).toBeVisible();
}

/**
 * Pays with the card form (the fake of support/mercadoPagoSdk.ts): a card approved, or one without funds, whose
 * rejection the page explains while the form stays for another card.
 */
export async function payAtMercadoPago(page: Page, outcome: 'approved' | 'rejected'): Promise<void> {
  if (outcome === 'rejected') {
    await payWithRefusedCard(page, 'insufficient_amount');
    await expect(page.getByText('Fondos insuficientes. Probá con otra tarjeta.')).toBeVisible();
  } else {
    await page.getByRole('button', { name: 'Pay with an approved card' }).click();
  }
}

/** T-E3-40: a card MercadoPago refuses for this reason. */
export async function payWithRefusedCard(page: Page, reason: CardRefusal): Promise<void> {
  await page.getByRole('button', { name: `Pay with a card refused: ${reason}`, exact: true }).click();
}

/**
 * The order number of the tracking page, "Pedido #1001": its heading while unpaid, the badge under the thanks once
 * paid (T-E7-44).
 */
export async function trackedOrderNumber(page: Page): Promise<number> {
  const number = page.getByText(/^Pedido #\d+$/);
  await expect(number).toBeVisible();
  return Number((await number.innerText()).replace('Pedido #', ''));
}

/**
 * UC-19 (T-E8-14): the buyer creates an account with its name and email, opens the verification link the store
 * emailed (read from the Resend stub) and signs in, so its next purchase is linked to the account (UC-21).
 */
export async function registerAndSignIn(page: Page, buyer: Buyer, password: string): Promise<void> {
  await page.goto('/cuenta/registro');
  await page.getByLabel('Nombre y apellido').fill(`${buyer.firstName} ${buyer.lastName}`);
  await page.getByLabel('Email').fill(buyer.email);
  await page.getByRole('textbox', { name: 'Contraseña' }).fill(password);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByText(buyer.email, { exact: true })).toBeVisible();

  let link: string | undefined;
  await expect(async () => {
    const emails = await emailsTo(buyer.email);
    link = emails.flatMap((email) => email.links).find((href) => href.includes('/cuenta/verificar'));
    expect(link).toBeDefined();
  }).toPass();
  await page.goto(link ?? '');
  await expect(page.getByText('¡Listo! Verificaste tu email. Ya podés ingresar.')).toBeVisible();

  await page.getByLabel('Email').fill(buyer.email);
  await page.getByRole('textbox', { name: 'Contraseña' }).fill(password);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page).not.toHaveURL(/\/cuenta\/ingresar/);
}

/**
 * The whole purchase of one variant, paid and approved; returns the order number. A guest's, or a signed-in
 * customer's when the page's browser signed in first (registerAndSignIn).
 */
export async function buyAsGuest(page: Page, product: ProductForSale, variant: Variant, buyer: Buyer): Promise<number> {
  await addToCart(page, product, variant);
  await fillCheckout(page, buyer);
  await confirmAndGoToPayment(page);
  await payAtMercadoPago(page, 'approved');
  await expect(page).toHaveURL(/\/pedido\//);
  await expect(page.getByText('Pagado', { exact: true })).toBeVisible();
  return trackedOrderNumber(page);
}
