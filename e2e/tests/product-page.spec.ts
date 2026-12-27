import type { Page } from '@playwright/test';
import { AdminApi, adminContext, type ProductForSale } from '../support/admin.ts';
import { expect, test } from '../support/fixtures.ts';
import { photoPng } from '../support/photo.ts';

/** UC-03 on a phone (T-E7-120, T-E7-121, T-E7-122) and the preview of UC-50, against the real store. */

test.skip(process.env.VIPS_BIN_DIR === undefined, 'needs libvips (VIPS_BIN_DIR)');

let admin: AdminApi;
let product: ProductForSale;

test.beforeAll(async ({ browser }) => {
  admin = await AdminApi.open(await adminContext(browser));
  product = await admin.createProductForSale({
    name: 'Pijama Barra',
    sizes: ['S', 'M'],
    colors: ['Rosa'],
    priceCents: 1_800_000,
    stock: 2,
  });
  await admin.uploadPhoto(product.id, photoPng(7));
  const { images } = await admin.call<{ images: { id: string }[] }>('GET', `/api/admin/catalog/products/${product.id}`, undefined, 200);
  await admin.call('PUT', `/api/admin/catalog/products/${product.id}/images/${images[0]!.id}/size-table`, { sizeTable: true }, 200);
});

/** The store of these tests has no contact data of its own: here it answers with a WhatsApp number. */
async function withWhatsApp(page: Page) {
  await page.route('**/api/store/contact', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...((await response.json()) as object), whatsAppNumber: '5493424000000' } });
  });
}

test('the fixed bar asks for the size first and then adds to the cart', async ({ page }) => {
  await page.goto(`/producto/${product.slug}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const pastTheButton = () =>
    page.evaluate(() => {
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' });
    });

  await pastTheButton();
  await page.getByRole('button', { name: 'Elegí tu talle' }).click();
  await expect(page.getByRole('radio', { name: 'S', exact: true })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Elegí tu talle' })).toBeHidden();

  await page.keyboard.press('Space');
  await pastTheButton();
  const bar = page.locator('.pdp-sticky-cta');
  await expect(bar.getByText('Talle S')).toBeVisible();
  await bar.getByRole('button', { name: 'Agregar al carrito' }).click();
  await expect(page.getByRole('dialog').getByRole('link', { name: product.name })).toBeVisible();
});

test('a product without stock only offers to ask for its return, on the card and on the fixed bar', async ({ page }) => {
  const gone = await admin.createProductForSale({ name: 'Pijama Agotado', sizes: ['4', '6'], colors: ['Rosa'], priceCents: 1_800_000, stock: 1 });
  for (const variant of gone.variants) {
    await admin.adjustStock(variant.id, -1);
  }
  await withWhatsApp(page);
  await page.goto(`/producto/${gone.slug}`);

  const card = page.locator('.pdp-card');
  const ask = card.getByRole('link', { name: /^Consultar reposición por WhatsApp/ });
  await expect(ask).toBeVisible();
  const message = new URL((await ask.getAttribute('href'))!).searchParams.get('text');
  expect(message).toBe(`Hola, ¿va a volver a haber stock de ${gone.name}? ${new URL(page.url()).origin}/producto/${gone.slug}`);
  await expect(card.getByText('Sin stock por ahora')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Agregar al carrito' })).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Calculá el envío' })).toHaveCount(0);
  await expect(page.getByRole('radio', { name: 'Talle 4, agotado' })).toBeDisabled();

  await page.evaluate(() => {
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' });
  });
  await expect(page.locator('.pdp-sticky-cta').getByRole('link', { name: /^Consultar reposición por WhatsApp/ })).toBeVisible();
});

test('a product with one size sold out sells the others as always', async ({ page }) => {
  const some = await admin.createProductForSale({ name: 'Pijama Parcial', sizes: ['4', '6', '8'], colors: ['Rosa'], priceCents: 1_800_000, stock: 2 });
  await admin.adjustStock(some.variants.find((variant) => variant.size === '6')!.id, -2);
  await withWhatsApp(page);
  await page.goto(`/producto/${some.slug}`);

  await expect(page.getByRole('radio', { name: 'Talle 6, agotado' })).toBeDisabled();
  await expect(page.getByRole('link', { name: /^Consultar reposición/ })).toHaveCount(0);
  // A phone: the description starts folded, so the purchase stays short.
  await expect(page.locator('.pdp-sections details').first()).not.toHaveAttribute('open');
  await page.getByText('4', { exact: true }).click();
  await page.locator('.pdp-card').getByRole('button', { name: /^Agregar al carrito/ }).click();
  await expect(page.getByRole('dialog').getByRole('link', { name: some.name })).toBeVisible();
});

test('the size table opens in a dialog that keeps the page still and gives the focus back', async ({ page }) => {
  await page.goto(`/producto/${product.slug}`);
  const link = page.getByRole('button', { name: 'Ver tabla de talles' });
  await link.click();

  const dialog = page.getByRole('dialog', { name: 'Guía de talles' });
  // The preview server of these tests has no photos: first the notice, then the photo once it answers.
  await expect(dialog.getByRole('alert')).toContainText('No pudimos cargar la imagen.');
  await page.route('**/uploads/**', (route) => route.fulfill({ contentType: 'image/png', body: photoPng(7, 300, 400) }));
  await dialog.getByRole('button', { name: 'Reintentar' }).click();
  await expect(dialog.getByRole('img', { name: /^Tabla de talles de/ })).toBeVisible();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY)).toBe('hidden');
  await page.keyboard.press('Escape');

  await expect(dialog).toBeHidden();
  await expect(link).toBeFocused();
});

test('the preview shows what is being typed, and the store does not', async ({ browser, page }) => {
  const context = await adminContext(browser);
  const office = await context.newPage();
  await office.goto(`/admin/productos/${product.id}`);
  const sent: string[] = [];
  office.on('request', (request) => {
    if (request.method() !== 'GET') {
      sent.push(request.url());
    }
  });
  await office.getByLabel('Nombre').fill('Pijama Sin Guardar');
  await office.getByRole('button', { name: 'Vista previa' }).click();

  const preview = office.frameLocator('iframe[title="Vista previa del producto"]');
  await expect(preview.getByRole('heading', { level: 1, name: 'Pijama Sin Guardar' })).toBeVisible();
  await expect(preview.getByRole('button', { name: 'Ver tabla de talles' })).toBeVisible();
  expect(sent).toEqual([]);

  await page.goto(`/producto/${product.slug}`);
  await expect(page.getByRole('heading', { level: 1, name: product.name })).toBeVisible();
  await context.close();
});
