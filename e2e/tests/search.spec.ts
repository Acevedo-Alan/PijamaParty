import { AdminApi, adminContext, type ProductForSale } from '../support/admin.ts';
import { expect, test } from '../support/fixtures.ts';

/** UC-26, T-E1-35: the search dialog in a real browser, where the page behind is out of reach and the focus returns. */

let product: ProductForSale;

test.beforeAll(async ({ browser }) => {
  const admin = await AdminApi.open(await adminContext(browser));
  product = await admin.createProductForSale({
    name: 'Pijama Búsqueda',
    sizes: ['M'],
    colors: ['Rosa'],
    priceCents: 1_800_000,
    stock: 2,
  });
});

test('the search finds without accents, keeps the focus inside, gives it back and remembers', async ({ page }) => {
  await page.goto('/');
  const opener = page.getByRole('button', { name: 'Buscar productos' });
  await opener.click();
  const dialog = page.getByRole('dialog', { name: 'Buscar' });
  const field = dialog.getByRole('combobox', { name: 'Buscar productos' });
  await expect(field).toBeFocused();
  await expect(dialog.getByRole('heading', { name: 'Búsquedas populares' })).toBeVisible();
  for (let presses = 0; presses < 5; presses++) {
    await page.keyboard.press('Shift+Tab');
    expect(await page.evaluate(() => document.activeElement === document.body || document.activeElement?.closest('dialog') !== null)).toBe(true);
  }

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();

  await opener.click();
  await field.fill('BUSQUEDA');
  const option = dialog.getByRole('option').filter({ hasText: product.name });
  await expect(option).toContainText('18.000');
  await option.click();
  await expect(page).toHaveURL(new RegExp(`/producto/${product.slug}$`));

  await opener.click();
  await dialog.getByRole('link', { name: 'BUSQUEDA', exact: true }).click();
  await expect(page).toHaveURL(/\/buscar\?q=BUSQUEDA$/);
});
