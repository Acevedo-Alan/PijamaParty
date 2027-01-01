import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium, expect, test, type BrowserContext } from '@playwright/test';
import lighthouse from 'lighthouse';
import { AdminApi, adminContext, type ProductForSale } from '../support/admin.ts';
import { photoPng } from '../support/photo.ts';
import { addToCart } from '../support/storefront.ts';
import { CADDY_URL } from '../stubs/settings.ts';

/**
 * T-E6-02 (RNF-11, RNF-31.4): Lighthouse in mobile mode (its default slow 4G and mid-range phone) on the pages
 * shoppers land on and the checkout. Each one must paint its largest element in under 3 seconds and score 90 or
 * more in accessibility. The pages are measured cold: the browser cache is cleared first, the cookies are kept.
 * T-E7-11 (UC-30, UC-13): on the new design, with the home page's character banner published, none of them shifts its
 * layout by 0.1 or more.
 */

const LCP_BUDGET_MS = 3_000;
const MIN_ACCESSIBILITY = 0.9;
const CLS_BUDGET = 0.1;
const DEBUGGING_PORT = 9333;
const REPORTS = 'lighthouse-report';
/** Enough for the first rows of a listing on a phone and on a computer. */
const PRODUCTS = 6;

test.describe.configure({ mode: 'serial' });

let products: ProductForSale[];
/** One browser for every page, which Lighthouse drives through its debugging port. */
let browser: BrowserContext;

test.beforeAll(async ({ browser: adminBrowser }) => {
  const context = await adminContext(adminBrowser);
  const admin = await AdminApi.open(context);
  await admin.setShippingCost('SANTA_FE', 500_000);
  const first = await admin.createProductForSale({
    name: 'Pijama Lighthouse',
    sizes: ['M'],
    colors: ['Rosa'],
    priceCents: 2_000_000,
    stock: 10,
  });
  products = [first];
  while (products.length < PRODUCTS) {
    products.push(
      await admin.createProductForSale({
        name: 'Pijama Lighthouse',
        sizes: ['M'],
        colors: ['Rosa'],
        priceCents: 2_000_000,
        stock: 10,
        category: first.category,
      }),
    );
  }
  for (const [index, product] of products.entries()) {
    await admin.uploadPhoto(product.id, photoPng(index + 1));
  }
  // The banner sits above the grid, the 5:4 shape it has on a computer.
  await admin.publishHomeBanner(photoPng(PRODUCTS + 1, 1500, 1200));
  await context.close();

  mkdirSync(REPORTS, { recursive: true });
  browser = await chromium.launchPersistentContext('', {
    baseURL: CADDY_URL,
    ignoreHTTPSErrors: true,
    args: [`--remote-debugging-port=${String(DEBUGGING_PORT)}`, '--ignore-certificate-errors'],
  });
});

test.afterAll(async () => {
  await browser.close();
});

interface Measure {
  largestContentfulPaintMs: number;
  cumulativeLayoutShift: number;
  accessibility: number;
}

/** Runs Lighthouse on one page, cold, and keeps its HTML report. */
async function measure(path: string, report: string): Promise<Measure> {
  const page = browser.pages()[0] ?? (await browser.newPage());
  const session = await browser.newCDPSession(page);
  await session.send('Network.clearBrowserCache');
  await session.detach();

  const result = await lighthouse(
    `${CADDY_URL}${path}`,
    {
      port: DEBUGGING_PORT,
      output: 'html',
      logLevel: 'error',
      onlyCategories: ['performance', 'accessibility'],
      // Keeps the cart's cookie for the checkout; the cache was cleared above.
      disableStorageReset: true,
    },
  );
  if (result === undefined) {
    throw new Error(`Lighthouse returned nothing for ${path}`);
  }
  writeFileSync(`${REPORTS}/${report}.html`, result.report as string);
  const { lhr } = result;
  if (lhr.runtimeError !== undefined) {
    throw new Error(`Lighthouse could not measure ${path}: ${lhr.runtimeError.message}`);
  }
  const measured = {
    largestContentfulPaintMs: lhr.audits['largest-contentful-paint']?.numericValue ?? Number.POSITIVE_INFINITY,
    cumulativeLayoutShift: lhr.audits['cumulative-layout-shift']?.numericValue ?? Number.POSITIVE_INFINITY,
    accessibility: lhr.categories['accessibility']?.score ?? 0,
  };
  console.log(`${report}: LCP ${String(Math.round(measured.largestContentfulPaintMs))} ms, `
    + `CLS ${measured.cumulativeLayoutShift.toFixed(3)}, `
    + `accessibility ${String(Math.round(measured.accessibility * 100))}, `
    + `performance ${String(Math.round((lhr.categories['performance']?.score ?? 0) * 100))}`);
  return measured;
}

function expectWithinBudget(measured: Measure): void {
  expect(measured.largestContentfulPaintMs).toBeLessThan(LCP_BUDGET_MS);
  expect(measured.accessibility).toBeGreaterThanOrEqual(MIN_ACCESSIBILITY);
  expect(measured.cumulativeLayoutShift).toBeLessThan(CLS_BUDGET);
}

test('photos are kept a year and index.html is checked on every visit', async () => {
  const detail = await browser.request.get(`/api/catalog/products/${products[0]!.slug}`);
  const { images } = (await detail.json()) as { images: { files: { url: string }[] }[] };
  const photo = await browser.request.get(images[0]!.files[0]!.url);
  expect(photo.status()).toBe(200);
  expect(photo.headers()['cache-control']).toBe('public, max-age=31536000, immutable');

  const missing = await browser.request.get('/uploads/no-such-photo-400.webp');
  expect(missing.status()).toBe(404);
  expect(missing.headers()['cache-control']).toBeUndefined();

  for (const path of ['/', `/producto/${products[0]!.slug}`]) {
    const html = await browser.request.get(path);
    expect(html.headers()['cache-control']).toBe('no-cache');
  }
});

test('the build is served Brotli or gzip compressed, and only the home page preloads its first photo (T-E6-28)', async () => {
  // T-E3-43: the HTML carries the nonce of its response, so Caddy compresses it as it answers; every browser takes gzip.
  const home = await browser.request.get('/', { headers: { 'Accept-Encoding': 'gzip' } });
  expect(home.headers()['content-encoding']).toBe('gzip');
  const html = await home.text();
  expect(html).toMatch(/<link rel="preload" as="image" href="[^"]*hero-family-640[^"]*" imagesrcset="[^"]*hero-family-768[^"]*" imagesizes="100vw" fetchpriority="high" media="\(max-width: 699\.98px\)"/);
  expect(html).toMatch(/<link rel="preload" as="image" [^>]*media="\(min-width: 700px\)"/);

  // T-E6-35: the letter of the title over the photo, and not the other weight.
  expect(html.match(/<link rel="preload" as="font" [^>]*href="\/assets\/fraunces-latin-[^"]+"/g)).toEqual([expect.stringContaining('fraunces-latin-600-normal')]);

  const other = await browser.request.get('/buscar', { headers: { 'Accept-Encoding': 'br' } });
  expect(await other.text()).not.toContain('as="image"');

  const script = /src="(\/assets\/index-[^"]+\.js)"/.exec(html)?.[1];
  expect(script).toBeDefined();
  expect((await browser.request.get(script!, { headers: { 'Accept-Encoding': 'br, gzip' } })).headers()['content-encoding']).toBe('br');
  expect((await browser.request.get(script!, { headers: { 'Accept-Encoding': 'gzip' } })).headers()['content-encoding']).toBe('gzip');
});

test('the home page paints in under 3 seconds on a phone with 4G', async () => {
  expectWithinBudget(await measure('/', 'home'));
});

test('a category listing paints in under 3 seconds on a phone with 4G', async () => {
  expectWithinBudget(await measure(`/categoria/${products[0]!.category.slug}`, 'listing'));
});

test('a product page paints in under 3 seconds on a phone with 4G', async () => {
  expectWithinBudget(await measure(`/producto/${products[0]!.slug}`, 'product'));
});

test('the checkout with one product paints in under 3 seconds on a phone with 4G', async () => {
  const page = browser.pages()[0] ?? (await browser.newPage());
  await addToCart(page, products[0]!, products[0]!.variants[0]!);

  expectWithinBudget(await measure('/checkout', 'checkout'));
});
