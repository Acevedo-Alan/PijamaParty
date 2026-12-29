import { expect, test } from '@playwright/test';
import { AdminApi, adminContext } from '../support/admin.ts';
import { photoPng } from '../support/photo.ts';

/** T-E7-156 (UC-30, UC-31, UC-32): the pages of the two audiences, and the photo of the "Adultos" card. */

test('a visitor opens the adults from the home page and the kids from the menu', async ({ browser, page }) => {
  const context = await adminContext(browser);
  const admin = await AdminApi.open(context);
  // The helper's products are for adults.
  const product = await admin.createProductForSale({
    name: 'Pijama Para Adultos',
    sizes: ['M'],
    colors: ['Rosa'],
    priceCents: 1_850_000,
    stock: 3,
  });
  await context.close();

  await page.goto('/');
  await page.getByRole('region', { name: 'Elegí para quién' }).getByRole('link', { name: 'Adultos' }).click();
  await expect(page).toHaveURL(/\/adultos$/);
  await expect(page).toHaveTitle('Pijamas para adultos | Pijama Party Santa Fe');
  await expect(page.getByRole('link', { name: product.name })).toBeVisible();

  await page.goto('/ninos');
  await expect(page.getByRole('heading', { level: 1, name: 'Niños' })).toBeVisible();
  await expect(page.getByRole('link', { name: product.name })).toHaveCount(0);
});

test('the administrator replaces the photo of the "Adultos" card and goes back to the store\'s own', async ({ browser, page }) => {
  const context = await adminContext(browser);
  const admin = await context.newPage();
  const section = admin.getByRole('region', { name: 'Foto de Adultos' });
  const link = page.getByRole('region', { name: 'Elegí para quién' }).getByRole('link', { name: 'Adultos' });
  const card = link.locator('img');

  await admin.goto('/admin/portada');
  await section
    .getByLabel('Cambiar la foto de Adultos (JPG, PNG o WebP)')
    .setInputFiles({ name: 'adultos.png', mimeType: 'image/png', buffer: photoPng(7, 600, 750) });
  await expect(section.getByRole('button', { name: 'Volver a la foto de la tienda' })).toBeVisible();

  // The preview has no /uploads: Caddy serves them. A photo that cannot load gives way to the store's own.
  await page.route('**/uploads/**', (route) => route.fulfill({ contentType: 'image/png', body: photoPng(7, 600, 750) }));
  await page.goto('/');
  // The photo is asked for when the section comes near the screen.
  await link.scrollIntoViewIfNeeded();
  await expect(card).toHaveAttribute('src', /^\/uploads\/home-adults-/);

  await section.getByRole('button', { name: 'Volver a la foto de la tienda' }).click();
  await expect(section.getByText('La tarjeta volvió a la foto de la tienda.')).toBeVisible();
  await page.reload();
  await link.scrollIntoViewIfNeeded();
  await expect(card).toHaveAttribute('src', /audience-adults/);
  await context.close();
});
