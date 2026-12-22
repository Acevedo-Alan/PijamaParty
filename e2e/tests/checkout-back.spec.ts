import { AdminApi, adminContext, type ProductForSale } from '../support/admin.ts';
import { expect, test } from '../support/fixtures.ts';
import { addToCart, fillCheckout, newBuyer } from '../support/storefront.ts';

/** UC-13 (T-E3-38): the browser's own "back", "forward" and reload keep the purchase. */

let product: ProductForSale;

test.beforeAll(async ({ browser }) => {
  const context = await adminContext(browser);
  const admin = await AdminApi.open(context);
  await admin.setShippingCost('SANTA_FE', 500_000);
  product = await admin.createProductForSale({
    name: 'Pijama Vuelta',
    sizes: ['M'],
    colors: ['Rosa'],
    priceCents: 2_000_000,
    stock: 5,
  });
  await context.close();
});

test('back goes to the previous step, and a reload keeps what was typed except the DNI', async ({ page }) => {
  const buyer = newBuyer();
  await addToCart(page, product, product.variants[0]!);
  await fillCheckout(page, buyer);

  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Medio de pago' })).toBeFocused();
  await page.goBack();
  await expect(page.getByLabel('DNI')).toHaveValue(buyer.nationalId);
  await page.goForward();
  await page.getByRole('button', { name: 'Revisar compra' }).click();
  await expect(page.getByRole('heading', { name: 'Revisá tu compra' })).toBeVisible();

  await page.reload();
  await expect(page.getByLabel('Email')).toHaveValue(buyer.email);
  await expect(page.getByLabel('Calle')).toHaveValue(buyer.street);
  await expect(page.getByLabel('DNI')).toHaveValue('');
  const stored = await page.evaluate(() => JSON.stringify({ ...sessionStorage, ...localStorage }));
  expect(stored).not.toContain(buyer.nationalId);

  // The reload went back to the entry of step 1, so one more "back" leaves the checkout.
  await expect.poll(() => page.evaluate(() => (history.state as { usr?: unknown } | null)?.usr ?? null)).toBeNull();
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`/producto/${product.slug}`));
});
