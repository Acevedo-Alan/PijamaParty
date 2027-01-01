import type { Page } from '@playwright/test';
import type { CardRefusal } from '../stubs/settings.ts';
import { AdminApi, adminContext, type ProductForSale } from '../support/admin.ts';
import { becomes, notifyAgain, payAgain, paymentsOf } from '../support/backdoors.ts';
import { expect, newBuyerContext, test } from '../support/fixtures.ts';
import {
  addToCart,
  buyAsGuest,
  confirmAndGoToPayment,
  fillCheckout,
  newBuyer,
  payAtMercadoPago,
  payWithRefusedCard,
  trackedOrderNumber,
} from '../support/storefront.ts';

/**
 * T-E3-40, T-E3-42 (UC-14, UC-15, UC-18, UC-33): each reason MercadoPago refuses a card for, told to the buyer in
 * plain words and kept with the order; then a refund, a chargeback and a second payment, which only warn.
 */

/** What the buyer reads, and what the administrator does, for each reason. */
const REASONS: readonly [CardRefusal, string, string][] = [
  ['insufficient_amount', 'Fondos insuficientes. Probá con otra tarjeta.', 'Fondos insuficientes'],
  ['bad_filled_card_data', 'Algún dato de la tarjeta no es correcto. Revisalos y probá de nuevo.', 'Datos de la tarjeta mal cargados'],
  ['required_call_for_authorize', 'Tu banco pide que autorices el pago. Comunicate con él y después probá de nuevo.', 'El banco pide autorizar el pago'],
  ['card_disabled', 'La tarjeta está deshabilitada. Activala con tu banco o probá con otra.', 'Tarjeta deshabilitada'],
  ['max_attempts_exceeded', 'Llegaste al límite de intentos con esta tarjeta. Probá con otra.', 'Demasiados intentos con la misma tarjeta'],
  [
    'high_risk',
    'Mercado Pago no pudo validar este pago. No insistas con otra tarjeta ahora: probá con tu cuenta de Mercado Pago o escribinos.',
    'Mercado Pago lo frenó por seguridad',
  ],
  ['rejected_by_issuer', 'Tu banco no autorizó el pago. Consultalo con tu banco o usá otro medio.', 'El banco no lo autorizó'],
  ['amount_limit_exceeded', 'La compra supera el límite de tu tarjeta. Probá con otra.', 'Supera el límite de la tarjeta'],
  ['invalid_installments', 'Esa cantidad de cuotas no está disponible. Elegí otra.', 'Cuotas no disponibles'],
  ['processing_error', 'Hubo un problema al procesar el pago. Esperá unos minutos antes de reintentar.', 'Error al procesarlo en Mercado Pago'],
  ['invalid_card_token', 'Volvé a cargar los datos de la tarjeta.', 'Había que volver a cargar la tarjeta'],
  ['something_new', 'El pago no se aprobó. Probá con otro medio o escribinos.', 'Otro motivo'],
];

test.describe.configure({ mode: 'serial' });

let admin: AdminApi;
let panel: Page;
let buyerPage: Page;
let product: ProductForSale;
let rejectedOrder: number;

test.beforeAll(async ({ browser }) => {
  const context = await adminContext(browser);
  admin = await AdminApi.open(context);
  await admin.setShippingCost('SANTA_FE', 500_000);
  product = await admin.createProductForSale({
    name: 'Pijama Motivo',
    sizes: ['M'],
    colors: ['Rosa'],
    priceCents: 2_000_000,
    stock: 5,
  });
  panel = await context.newPage();
  buyerPage = await (await newBuyerContext(browser)).newPage();
  await addToCart(buyerPage, product, product.variants[0]!);
  await fillCheckout(buyerPage, newBuyer());
  await confirmAndGoToPayment(buyerPage);
  rejectedOrder = await trackedOrderNumber(buyerPage);
});

test.afterAll(async () => {
  await buyerPage.context().close();
  await panel.context().close();
});

async function openInPanel(number: number): Promise<void> {
  await panel.goto('/admin/pedidos?vista=todos');
  await panel.getByRole('link', { name: `#${String(number)}` }).first().click();
  await expect(panel.getByRole('region', { name: `Pedido #${String(number)}` })).toBeVisible();
}

function attempts() {
  return panel.getByRole('region', { name: 'Intentos de pago' }).getByRole('listitem');
}

/** RNF-22: 5 cards a minute per buyer; the tests stay within the real limit. */
const BETWEEN_CARDS_MS = 13_000;
let lastCard = 0;

async function waitForAnotherCard(): Promise<void> {
  const left = lastCard + BETWEEN_CARDS_MS - Date.now();
  if (left > 0) {
    await buyerPage.waitForTimeout(left);
  }
  lastCard = Date.now();
}

for (const [index, [reason, told, kept]] of REASONS.entries()) {
  test(`a card refused for ${reason} says what to do and keeps the reason with the order`, async () => {
    await waitForAnotherCard();
    await payWithRefusedCard(buyerPage, reason);

    const alert = buyerPage.getByRole('alert').filter({ hasText: told });
    await expect(alert).toBeVisible();
    await expect.poll(async () => (await paymentsOf(rejectedOrder)).length).toBe(index + 1);
    await expect(alert).not.toContainText(/fraude|_/i);
    await expect(buyerPage.getByRole('button', { name: 'Pay with an approved card' })).toBeVisible();

    await openInPanel(rejectedOrder);
    await expect(attempts()).toHaveCount(index + 1);
    await expect(attempts().last()).toContainText('Rechazado');
    await expect(attempts().last()).toContainText(kept);
    await expect(attempts().last()).toContainText(/\d{1,2}:\d{2}/);
  });
}

test('after every refusal, an approved card still pays the order once', async () => {
  await waitForAnotherCard();
  await payAtMercadoPago(buyerPage, 'approved');

  await expect(buyerPage.getByText('Pagado', { exact: true })).toBeVisible();
  await openInPanel(rejectedOrder);
  await expect(attempts()).toHaveCount(REASONS.length + 1);
  await expect(attempts().last()).toContainText('Aprobado');
  await expect(panel.getByRole('alert')).toHaveCount(0);
  expect(await admin.availableUnits(product.slug, product.variants[0]!.id)).toBe(4);
});

test('a partial refund, a refund and a chargeback warn without changing the order or the stock', async ({ page }) => {
  const number = await buyAsGuest(page, product, product.variants[0]!, newBuyer());
  const [payment] = await paymentsOf(number);
  const units = await admin.availableUnits(product.slug, product.variants[0]!.id);

  for (const [change, warning] of [
    ['partially_refunded', 'Parte de un pago de este pedido se devolvió'],
    ['refunded', 'Un pago de este pedido se devolvió'],
    ['charged_back', 'Hay un contracargo'],
  ] as const) {
    expect(await becomes(payment!.id, change)).toBe(200);
    expect(await notifyAgain(payment!.id)).toBe(200);
    await openInPanel(number);
    await expect(panel.getByRole('alert').filter({ hasText: warning })).toBeVisible();
    // A refund of the rest replaces the partial one.
    await expect(panel.getByRole('alert')).toHaveCount(change === 'charged_back' ? 2 : 1);
  }

  await expect(attempts()).toHaveCount(4);
  await expect(panel.getByRole('button', { name: 'Preparar', exact: true })).toBeEnabled();
  expect(await admin.availableUnits(product.slug, product.variants[0]!.id)).toBe(units);
  await page.reload();
  await expect(page.getByText('Pagado', { exact: true })).toBeVisible();
  await panel.goto('/admin');
  await panel.getByRole('link', { name: `Revisar el pago del pedido #${String(number)}` }).click();
  await expect(panel.getByRole('alert').filter({ hasText: 'Hay un contracargo' })).toBeVisible();
});

test('a second payment and one for another amount warn without changing the order or the stock', async ({ page }) => {
  const number = await buyAsGuest(page, product, product.variants[0]!, newBuyer());
  const units = await admin.availableUnits(product.slug, product.variants[0]!.id);

  expect(await notifyAgain(await payAgain(number, 25_000))).toBe(200);
  await openInPanel(number);
  await expect(panel.getByRole('alert').filter({ hasText: 'más de un pago aprobado' })).toBeVisible();
  await expect(panel.getByRole('alert').filter({ hasText: 'monto distinto' })).toHaveCount(0);

  expect(await notifyAgain(await payAgain(number, 100))).toBe(200);
  await openInPanel(number);
  await expect(panel.getByRole('alert').filter({ hasText: 'monto distinto' })).toBeVisible();

  await expect(panel.getByRole('button', { name: 'Preparar', exact: true })).toBeEnabled();
  expect(await admin.availableUnits(product.slug, product.variants[0]!.id)).toBe(units);
});
