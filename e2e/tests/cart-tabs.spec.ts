import { AdminApi, adminContext, type ProductForSale } from '../support/admin.ts';
import { expect, test } from '../support/fixtures.ts';
import { addToCart, confirmAndGoToPayment, fillCheckout, newBuyer } from '../support/storefront.ts';

/** UC-09 (T-E2-14): the store open in two tabs of the same browser shows one cart. */

let product: ProductForSale;

test.beforeAll(async ({ browser }) => {
  const context = await adminContext(browser);
  const admin = await AdminApi.open(context);
  await admin.setShippingCost('SANTA_FE', 500_000);
  product = await admin.createProductForSale({
    name: 'Pijama Pestaña',
    sizes: ['M'],
    colors: ['Rosa'],
    priceCents: 2_000_000,
    stock: 5,
  });
  await context.close();
});

test('a product added in one tab shows in the other, and the order placed empties both', async ({ page, context }) => {
  const other = await context.newPage();
  await other.goto('/terminos');
  const units = other.getByRole('banner').getByRole('button', { name: /carrito/i });
  await expect(units).toBeVisible();
  await expect(units).not.toHaveAccessibleName(/1/);

  await addToCart(page, product, product.variants[0]!);
  await expect(units).toHaveAccessibleName(/1/);

  await fillCheckout(page, newBuyer());
  await confirmAndGoToPayment(page);
  await expect(units).not.toHaveAccessibleName(/1/);
});
