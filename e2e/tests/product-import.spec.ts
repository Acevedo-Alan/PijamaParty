import type { Page } from '@playwright/test';
import { AdminApi, adminContext } from '../support/admin.ts';
import { expect, test } from '../support/fixtures.ts';

/** T-E1-27 (UC-49): products from a CSV on a 360 px phone, against the real server and database. */

interface ListedProduct {
  id: string;
  name: string;
  published: boolean;
}

interface StoredProduct {
  published: boolean;
  description: string;
  images: unknown[];
  season: string;
  audience: string;
  variants: { size: string; color: string; priceCents: number | null }[];
}

async function productsNamed(api: AdminApi, search: string): Promise<ListedProduct[]> {
  const url = `/api/admin/catalog/products?q=${encodeURIComponent(search)}`;
  return (await api.call<{ items: ListedProduct[] }>('GET', url, undefined, 200)).items;
}

async function expectNoSidewaysScroll(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

test('a CSV creates hidden products after its preview, and importing it again creates nothing', async ({ browser }, info) => {
  const context = await adminContext(browser);
  const api = await AdminApi.open(context);
  const stored = await api.createProductForSale({
    name: 'Medias 3/4 EL ETERNAUTA',
    sizes: ['Único'],
    colors: ['Negro'],
    priceCents: 900_000,
    stock: 3,
  });
  const csv = `\uFEFFnombre,descripcion,precio,categoria,talles,colores,stock,precios_por_talle,temporada,publico\r
Bata Importada Ñandú,"Suave, cómoda.\r
Talle único.",27850.50,Batas importadas (revisar adulto/infantil),,,,,,\r
Pijama Importado,,30000,Batas importadas,"S, M, L",Rosa,,"S=27500, L=",Verano,Infantil\r
${stored.name.toLowerCase()},Otra,100,Medias,,,,,,\r
Pijama sin precio,,,Pijamas,,,,,,\r
`;
  const file = { name: 'productos.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) };

  const admin = await context.newPage();
  await admin.setViewportSize({ width: 360, height: 800 });
  await admin.goto('/admin/productos');
  await admin.getByRole('link', { name: 'Importar productos' }).click();
  await admin.getByLabel('Archivo .csv con los productos').setInputFiles(file);

  await expect(admin.getByText('Todavía no se creó nada. Hay 2 productos nuevos.')).toBeVisible();
  await expect(admin.getByText('Ya existen y no se tocan (1)')).toBeVisible();
  await expect(admin.getByText('Filas con problemas (1)')).toBeVisible();
  await expect(admin.getByText('Categorías nuevas (1)')).toBeVisible();
  await expect(admin.getByText('Precios distintos por talle (1)')).toBeVisible();
  await expectNoSidewaysScroll(admin);
  expect(await productsNamed(api, 'importad')).toHaveLength(0);
  await info.attach('preview at 360 px', { body: await admin.screenshot({ path: info.outputPath('preview-360.png'), fullPage: true }), contentType: 'image/png' });

  await admin.getByLabel('Temporada').selectOption('MID_SEASON');
  await admin.getByLabel('Público').selectOption({ label: 'Adultos' });
  const confirm = admin.getByRole('button', { name: 'Crear 2 productos' });
  expect(Math.round((await confirm.boundingBox())?.height ?? 0)).toBeGreaterThanOrEqual(44);
  await confirm.click();
  await expect(admin.getByText('Listo: se crearon los productos. Están ocultos.')).toBeVisible();
  await expectNoSidewaysScroll(admin);
  const download = admin.waitForEvent('download');
  await admin.getByRole('button', { name: 'Descargar listado de carpetas' }).click();
  expect((await download).suggestedFilename()).toBe('carpetas-de-fotos.csv');
  await info.attach('result at 360 px', { body: await admin.screenshot({ path: info.outputPath('result-360.png'), fullPage: true }), contentType: 'image/png' });

  const [bata] = await productsNamed(api, 'bata importada nandu');
  const detail = await api.call<StoredProduct>('GET', `/api/admin/catalog/products/${bata?.id ?? ''}`, undefined, 200);
  expect(detail).toMatchObject({
    published: false,
    // T-E7-156: a product for adults.
    audience: 'UNISEX',
    description: 'Suave, cómoda.\r\nTalle único.',
    images: [],
    variants: [{ size: 'Único', color: 'Único', priceCents: 2_785_050 }],
  });
  const [pijama] = await productsNamed(api, 'pijama importado');
  expect(await api.call<StoredProduct>('GET', `/api/admin/catalog/products/${pijama?.id ?? ''}`, undefined, 200)).toMatchObject({
    season: 'SUMMER',
    audience: 'KIDS',
    variants: [
      { size: 'S', priceCents: 2_750_000 },
      { size: 'M', priceCents: 3_000_000 },
      { size: 'L', priceCents: null },
    ],
  });

  // T-E1-28: the new category shows in the store once one of its products is published.
  const shopCategories = async () => (await api.call<{ items: { name: string }[] }>('GET', '/api/catalog/categories', undefined, 200)).items.map(({ name }) => name);
  expect(await shopCategories()).not.toContain('Batas importadas');
  await api.call('POST', `/api/admin/catalog/products/${pijama?.id ?? ''}/publish`, undefined, 200);
  expect(await shopCategories()).toContain('Batas importadas');
  expect(await api.call<StoredProduct>('GET', `/api/admin/catalog/products/${stored.id}`, undefined, 200)).toMatchObject({
    published: true,
    variants: [{ priceCents: 900_000 }],
  });

  // The same file again.
  await admin.getByLabel('Archivo .csv con los productos').setInputFiles(file);
  await expect(admin.getByText('No hay productos nuevos para crear.')).toBeVisible();
  await expect(admin.getByText('Ya existen y no se tocan (3)')).toBeVisible();
  await context.close();
});
