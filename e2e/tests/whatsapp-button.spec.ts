import { AdminApi, adminContext, type ProductForSale } from '../support/admin.ts';
import { expect, test } from '../support/fixtures.ts';
import { addToCart, confirmAndGoToPayment, fillCheckout, newBuyer, withWhatsApp } from '../support/storefront.ts';

/** UC-31 (T-E7-138): the floating WhatsApp button shows where people look around, never where they buy or pay. */

const PHONES = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
];

let product: ProductForSale;

test.beforeAll(async ({ browser }) => {
  const context = await adminContext(browser);
  const admin = await AdminApi.open(context);
  await admin.setShippingCost('SANTA_FE', 500_000);
  product = await admin.createProductForSale({
    name: 'Pijama Flotante',
    sizes: ['M'],
    colors: ['Rosa'],
    priceCents: 2_000_000,
    stock: 6,
  });
  await context.close();
});

for (const viewport of PHONES) {
  test(`on a ${String(viewport.width)} px phone, the listing has the button and the product, the cart, the checkout and the payment do not`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await withWhatsApp(page);
    const floating = page.locator('.whatsapp-button');

    await page.goto(`/categoria/${product.category.slug}`);
    await expect(page.getByRole('link', { name: product.name })).toBeVisible();
    await expect(floating).toBeVisible();
    // Once its entrance ends: 44 px or more to tap, 16 px clear of the screen's edges, wherever the page is.
    await expect(async () => {
      const box = (await floating.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      expect(Math.round(viewport.width - box.x - box.width)).toBe(16);
      expect(Math.round(viewport.height - box.y - box.height)).toBe(16);
    }).toPass();
    await page.mouse.wheel(0, 200);
    await expect(floating).toBeVisible();
    await page.getByRole('banner').getByRole('button', { name: /carrito/i }).click();
    await expect(page.getByRole('dialog', { name: 'Mi carrito' })).toBeVisible();
    await expect(floating).toBeHidden();

    await addToCart(page, product, product.variants[0]!);
    await expect(floating).toHaveCount(0);
    await fillCheckout(page, newBuyer());
    await expect(floating).toHaveCount(0);
    await confirmAndGoToPayment(page);
    await expect(floating).toHaveCount(0);
  });
}
