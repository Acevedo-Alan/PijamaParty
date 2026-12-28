import { AdminApi, adminContext, type ProductForSale } from '../support/admin.ts';
import { expect, test } from '../support/fixtures.ts';

/** UC-02: the filters panel (T-E7-128) against the real store. The category holds this product alone. */

let product: ProductForSale;

test.beforeAll(async ({ browser }) => {
  const admin = await AdminApi.open(await adminContext(browser));
  product = await admin.createProductForSale({
    name: 'Pijama Filtros',
    sizes: ['S', 'M'],
    colors: ['Rosa'],
    priceCents: 1_800_000,
    stock: 2,
  });
});

test('the panel counts before applying, the listing follows, and the chips undo it', async ({ page }) => {
  await page.goto(`/categoria/${product.category.slug}`);
  // On a phone one button opens the panel (T-E7-141).
  const opener = page.getByRole('button', { name: 'Filtros', exact: true });
  await opener.click();
  const panel = page.getByRole('dialog', { name: 'Filtros' });
  await expect(panel.getByRole('button', { name: 'Ver 1 resultado' })).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(opener).toBeFocused();

  await opener.click();
  // It opens with no group chosen (T-E7-141).
  await panel.getByRole('button', { name: 'Talle' }).click();
  // The labels, as a finger does: the click waits for the sheet to be still.
  await panel.locator('label', { has: page.getByRole('checkbox', { name: 'M', exact: true }) }).click();
  await expect(panel.getByRole('checkbox', { name: 'M', exact: true })).toBeChecked();
  await panel.locator('label', { has: page.getByRole('switch') }).click();
  await panel.getByRole('button', { name: 'Ver 1 resultado' }).click();

  await expect(panel).toBeHidden();
  await expect(page).toHaveURL(/\?talle=M&stock=si$/);
  await expect(page.getByRole('link', { name: product.name }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Limpiar todo' }).click();
  await expect(page).toHaveURL(new RegExp(`/categoria/${product.category.slug}$`));
});

test('a shared link without matches says so and offers to clear the filters', async ({ page }) => {
  await page.goto(`/categoria/${product.category.slug}?precio-hasta=1000`);

  await expect(page.getByText('No encontramos eso con esos filtros.')).toBeVisible();
  await page.getByRole('button', { name: 'Limpiar filtros' }).click();
  await expect(page.getByRole('link', { name: product.name }).first()).toBeVisible();
});
