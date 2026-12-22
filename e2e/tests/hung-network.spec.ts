import { AdminApi, adminContext, type ProductForSale } from '../support/admin.ts';
import { expect, test } from '../support/fixtures.ts';
import { addToCart, confirmAndGoToPayment, fillCheckout, newBuyer } from '../support/storefront.ts';

/** RNF-21 (T-E6-29): a request that hangs ends in an error the shopper can retry, and never in two orders. */

let product: ProductForSale;

test.beforeAll(async ({ browser }) => {
  const context = await adminContext(browser);
  const admin = await AdminApi.open(context);
  await admin.setShippingCost('SANTA_FE', 500_000);
  product = await admin.createProductForSale({
    name: 'Pijama Espera',
    sizes: ['M'],
    colors: ['Rosa'],
    priceCents: 2_000_000,
    stock: 5,
  });
  await context.close();
});

test('a product that hangs offers "Reintentar" after 15 seconds, and it works', async ({ page }) => {
  test.setTimeout(60_000);
  const hung = `**/api/catalog/products/${product.slug}`;
  await page.route(hung, () => undefined);
  await page.goto(`/producto/${product.slug}`);

  const retry = page.getByRole('main').getByRole('button', { name: 'Reintentar' });
  await expect(retry).toBeVisible({ timeout: 20_000 });
  await page.unroute(hung);
  await retry.click();

  await expect(page.getByRole('heading', { name: product.name })).toBeVisible();
});

test('a confirmation whose answer is lost is repeated with the same key and gives one order', async ({ page }) => {
  test.setTimeout(120_000);
  await addToCart(page, product, product.variants[0]!);
  await fillCheckout(page, newBuyer());
  const keys: (string | undefined)[] = [];
  let placed: { number?: number } = {};
  // The server places the order, but its answer never reaches the page.
  await page.route('**/api/checkout', async (route) => {
    keys.push(route.request().headers()['idempotency-key']);
    if (keys.length === 1) {
      placed = (await (await route.fetch()).json()) as { number?: number };
      return;
    }
    await route.continue();
  });

  await page.getByRole('button', { name: 'Confirmar y pagar' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toBeVisible({ timeout: 35_000 });
  const answer = page.waitForResponse('**/api/checkout');
  await confirmAndGoToPayment(page);

  expect(keys).toHaveLength(2);
  expect(keys[1]).toBe(keys[0]);
  expect(((await (await answer).json()) as { number?: number }).number).toBe(placed.number);
});
