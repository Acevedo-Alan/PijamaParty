import type { Locator, Page } from '@playwright/test';
import { jpgBytes, zipOf } from '../../frontend/src/test/zip.ts';
import { AdminApi, adminContext, type ProductForSale } from '../support/admin.ts';
import { expect, test } from '../support/fixtures.ts';
import { photoPng } from '../support/photo.ts';

/**
 * T-E1-26 (UC-06, UC-48): the photos of several products from one zip on a 360 px phone, and photos dropped on a
 * product's page on a computer. The server converts them with libvips (VIPS_BIN_DIR), which the CI job does not have.
 */
test.skip(process.env.VIPS_BIN_DIR === undefined, 'needs libvips (VIPS_BIN_DIR)');

interface StoredPhotos {
  images: { files: { width: number; url: string }[] }[];
}

async function photosOf(api: AdminApi, product: ProductForSale): Promise<StoredPhotos['images']> {
  return (await api.call<StoredPhotos>('GET', `/api/admin/catalog/products/${product.id}`, undefined, 200)).images;
}

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

async function expectTouchTarget(target: Locator): Promise<void> {
  expect(Math.round((await target.boundingBox())?.height ?? 0)).toBeGreaterThanOrEqual(44);
}

function product(api: AdminApi, name: string): Promise<ProductForSale> {
  return api.createProductForSale({ name, sizes: ['M'], colors: ['Rosa'], priceCents: 2_000_000, stock: 3 });
}

test('a zip fills several products after its preview, and importing it again repeats nothing', async ({ browser }, info) => {
  const context = await adminContext(browser);
  const api = await AdminApi.open(context);
  const luna = await product(api, 'Pijama Luna Ñandú');
  const bata = await product(api, 'Bata');
  const zip = Buffer.from(
    zipOf([
      { path: `fotos/${luna.name}/10.png`, content: photoPng(3, 300, 400), stored: true },
      { path: `fotos/${luna.name}/1.png`, content: photoPng(1, 1500, 2000), stored: true },
      { path: `fotos/${luna.name}/2.jpg`, content: jpgBytes('broken') },
      { path: `fotos/${bata.slug}/1.png`, content: photoPng(4, 300, 400), stored: true },
      { path: 'fotos/no-existe/1.png', content: photoPng(5, 300, 400), stored: true },
      { path: `fotos/${bata.slug}/nota.jpg`, content: 'no es una foto' },
      { path: '../../etc/1.png', content: photoPng(6, 300, 400), stored: true },
    ]),
  );
  const file = { name: 'fotos.zip', mimeType: 'application/zip', buffer: zip };

  const admin = await context.newPage();
  await admin.setViewportSize({ width: 360, height: 800 });
  await admin.goto('/admin/productos');
  await expectNoSidewaysScroll(admin);
  await admin.getByRole('link', { name: 'Importar fotos' }).click();
  await admin.getByLabel('Archivo .zip con las fotos').setInputFiles(file);

  await expect(admin.getByText('Todavía no se subió nada. Hay 4 fotos listas.')).toBeVisible();
  await expect(admin.getByText('Se suben 3 fotos: 1.png, 2.jpg, 10.png')).toBeVisible();
  await expect(admin.getByText('Carpetas sin producto (1)')).toBeVisible();
  await expect(admin.getByText('Archivos rechazados (2)')).toBeVisible();
  expect(await photosOf(api, luna)).toHaveLength(0);
  await expectNoSidewaysScroll(admin);
  await expectTouchTarget(admin.getByRole('button', { name: 'Subir 4 fotos' }));
  await info.attach('preview at 360 px', { body: await admin.screenshot({ path: info.outputPath('preview-360.png'), fullPage: true }), contentType: 'image/png' });

  await admin.getByRole('button', { name: 'Subir 4 fotos' }).click();
  await expect(admin.getByText('Terminó. 1 foto no se pudo subir.')).toBeVisible({ timeout: 60_000 });
  await expect(admin.getByText('3 de 4 subidas')).toBeVisible();
  await expectNoSidewaysScroll(admin);
  await info.attach('result at 360 px', { body: await admin.screenshot({ path: info.outputPath('result-360.png'), fullPage: true }), contentType: 'image/png' });
  const stored = await photosOf(api, luna);
  expect(stored).toHaveLength(2);
  expect(stored[0]?.files.every(({ url }) => url.endsWith('.webp'))).toBe(true);
  expect(await photosOf(api, bata)).toHaveLength(1);

  // The same zip again: only the broken photo is left to upload.
  await admin.getByLabel('Archivo .zip con las fotos').setInputFiles(file);
  await expect(admin.getByText('Todavía no se subió nada. Hay 1 foto lista.')).toBeVisible();
  await expect(admin.getByText('2 fotos ya estaban subidas.')).toBeVisible();
  await context.close();
});

test('photos dropped on a product page are uploaded, up to 8', async ({ browser }, info) => {
  const context = await adminContext(browser);
  const api = await AdminApi.open(context);
  const luna = await product(api, 'Pijama Sol');
  const admin = await context.newPage();
  await admin.setViewportSize({ width: 1280, height: 900 });
  await admin.goto(`/admin/productos/${luna.id}`);
  const zone = admin.locator('.drop-zone');
  await zone.waitFor();

  const photos = Array.from({ length: 9 }, (_, index) => photoPng(index + 10, 120, 160).toString('base64'));
  const transfer = await admin.evaluateHandle((files) => {
    const data = new DataTransfer();
    files.forEach((base64, index) => {
      const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
      data.items.add(new File([bytes], `${String(index + 1)}.png`, { type: 'image/png' }));
    });
    return data;
  }, photos);
  await zone.dispatchEvent('drop', { dataTransfer: transfer });

  await expect(admin.getByText('Subida', { exact: true })).toHaveCount(8, { timeout: 60_000 });
  await expect(admin.getByText('Un producto tiene como máximo 8 fotos.')).toHaveCount(1);
  expect(await photosOf(api, luna)).toHaveLength(8);
  await admin.setViewportSize({ width: 360, height: 800 });
  await expectNoSidewaysScroll(admin);
  await info.attach('product at 360 px', { body: await admin.screenshot({ path: info.outputPath('product-360.png'), fullPage: true }), contentType: 'image/png' });
  await context.close();
});
