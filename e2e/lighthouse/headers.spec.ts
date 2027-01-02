import { expect, test, type APIResponse, type Page } from '@playwright/test';
import { AdminApi, adminContext, type ProductForSale } from '../support/admin.ts';
import { photoPng } from '../support/photo.ts';
import { prepareContext } from '../support/fixtures.ts';
import { addToCart, confirmAndGoToPayment, fillCheckout, newBuyer } from '../support/storefront.ts';

/**
 * T-E6-03 (RNF-15, RNF-29.9): the security headers of the production Caddy image (lighthouse/caddy.setup.ts) on the
 * storefront, the API and a photo, and no content security policy violation on the pages shoppers use. The image is
 * built without analytics ids, so the analytics domains are not exercised here (T-E6-16).
 */

let product: ProductForSale;

test.beforeAll(async ({ browser }) => {
  const context = await adminContext(browser);
  const admin = await AdminApi.open(context);
  await admin.setShippingCost('SANTA_FE', 500_000);
  product = await admin.createProductForSale({
    name: 'Pijama Cabeceras',
    sizes: ['M'],
    colors: ['Rosa'],
    priceCents: 2_000_000,
    stock: 10,
  });
  await admin.uploadPhoto(product.id, photoPng(1));
  await context.close();
});

/** The nonce of a response's content security policy. */
function nonceOf(headers: Record<string, string>): string | undefined {
  return /'nonce-([^']*)'/.exec(headers['content-security-policy'] ?? '')?.[1];
}

function expectSecurityHeaders(response: APIResponse): void {
  const headers = response.headers();
  expect(headers['strict-transport-security']).toBe('max-age=31536000; includeSubDomains');
  expect(headers['content-security-policy']).toContain("default-src 'self'");
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(headers['content-security-policy']).toContain("object-src 'none'");
  // T-E3-31: MercadoPago's card form runs inside the order's page; scripts stay without 'unsafe-inline'
  expect(headers['content-security-policy']).toContain('https://sdk.mercadopago.com');
  expect(headers['content-security-policy']).toContain('frame-src https://*.mercadopago.com');
  expect(headers['content-security-policy']).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  // T-E3-43: of the inline scripts, only the ones with this response's nonce; and no wildcard for every site
  expect(nonceOf(headers)).toMatch(/^[0-9a-f-]{36}$/);
  const scripts = /script-src ([^;]*)/.exec(headers['content-security-policy'] ?? '')?.[1]?.split(' ') ?? [];
  expect(scripts).toEqual(["'self'", `'nonce-${String(nonceOf(headers))}'`, 'https://www.googletagmanager.com',
    'https://connect.facebook.net', 'https://sdk.mercadopago.com', 'https://*.mercadopago.com', 'https://http2.mlstatic.com']);
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
  expect(headers['permissions-policy']).toBe('camera=(), microphone=(), geolocation=()');
  expect(headers['server']).toBeUndefined();
}

test('the storefront, the API and the photos carry the security headers', async ({ request }) => {
  const detail = await request.get(`/api/catalog/products/${product.slug}`);
  const { images } = (await detail.json()) as { images: { files: { url: string }[] }[] };

  for (const path of ['/', `/producto/${product.slug}`, '/api/health', images[0]!.files[0]!.url]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    expectSecurityHeaders(response);
  }
  // An answer of the backend that is not a success keeps them too.
  const missing = await request.get('/api/catalog/products/no-such-product');
  expect(missing.status()).toBe(404);
  expectSecurityHeaders(missing);
});

test('the page of an invitation tells no other site its address, and stays out of the caches and the search engines (T-E8-58)', async ({ request }) => {
  const headers = (await request.get('/admin/invitacion')).headers();
  expect(headers['referrer-policy']).toBe('no-referrer');
  expect(headers['x-robots-tag']).toBe('noindex');
  expect(headers['cache-control']).toBe('no-store');
  expect((await request.get('/admin/ingresar')).headers()['referrer-policy']).toBe('strict-origin-when-cross-origin');
});

/** Collects the CSP violations the page reports, from before its first script runs. */
async function watchViolations(page: Page): Promise<() => Promise<string[]>> {
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { cspViolations: string[] }).cspViolations = seen;
    document.addEventListener('securitypolicyviolation', (event) => {
      seen.push(`${event.effectiveDirective} ${event.blockedURI}`);
    });
  });
  return () => page.evaluate(() => (window as unknown as { cspViolations: string[] }).cspViolations);
}

test('the home page, a listing, a product page and the checkout break no content security policy rule', async ({
  page,
}) => {
  const violations = await watchViolations(page);
  const visited: Record<string, string[]> = {};

  for (const path of ['/', `/categoria/${product.category.slug}`, `/producto/${product.slug}`]) {
    await page.goto(path, { waitUntil: 'networkidle' });
    visited[path] = await violations();
  }
  await addToCart(page, product, product.variants[0]!);
  await page.goto('/checkout', { waitUntil: 'networkidle' });
  visited['/checkout'] = await violations();

  expect(visited).toEqual({
    '/': [],
    [`/categoria/${product.category.slug}`]: [],
    [`/producto/${product.slug}`]: [],
    '/checkout': [],
  });
});

test('every page carries the nonce of its own response, new each time, and no browser keeps one page with the nonce of another (T-E3-43)', async ({ request }) => {
  const seen = new Set<string>();
  for (const path of ['/', '/', '/checkout', '/pedido/abc']) {
    const response = await request.get(path);
    const nonce = nonceOf(response.headers());
    expect(await response.text(), path).toContain(`<meta property="csp-nonce" nonce="${String(nonce)}"`);
    // Without them the browser cannot ask "has it changed?" and get a 304 with a newer policy than the page it kept.
    expect(response.headers()['etag'], path).toBeUndefined();
    expect(response.headers()['last-modified'], path).toBeUndefined();
    expect(response.headers()['content-encoding'], path).toBeDefined();
    // Nothing shared may answer with a kept page, and its nonce, without asking here.
    expect(response.headers()['cache-control'], path).toBe('no-cache');
    seen.add(String(nonce));
  }
  expect(seen.size).toBe(4);
});

test('nothing a visitor sends runs as a template of Caddy, and only the build answers HTML (T-E3-43)', async ({ request }) => {
  const plain = (html: string) => html.replace(/nonce="[0-9a-f-]{36}"/, '');
  const page = plain(await (await request.get('/buscar')).text());
  const template = encodeURIComponent('{{env "PATH"}}');
  for (const path of [`/buscar?q=${template}`, `/${template}`, `/pedido/${template}.html`]) {
    const response = await request.get(path, { headers: { 'X-Template': '{{env "PATH"}}', Referer: 'https://example.com/{{now}}' } });
    expect(plain(await response.text()), path).toBe(page);
  }
  // What the administrator uploads is another folder, which answers photos and nothing else.
  expect((await request.get('/uploads/page.html')).status()).toBe(404);
});

test("MercadoPago's device script runs on the payment page and breaks no policy rule, and an inline script without the nonce does not run (T-E3-43)", async ({
  page,
  context,
}) => {
  await prepareContext(context);
  await context.route(/^https:\/\/www\.mercadoli(bre|vre)\.com\//, (route) => route.fulfill({ contentType: 'image/png', body: photoPng(2) }));
  const violations = await watchViolations(page);
  await addToCart(page, product, product.variants[0]!);
  await fillCheckout(page, newBuyer());
  await confirmAndGoToPayment(page);

  await expect.poll(() => page.evaluate(() => (window as unknown as { e2eDeviceProfile?: boolean }).e2eDeviceProfile)).toBe(true);
  // The images the real script measures with.
  const loaded = await page.evaluate(() =>
    Promise.all(
      ['https://www.mercadolibre.com/probe.png', 'https://www.mercadolivre.com/probe.png'].map(
        (src) =>
          new Promise<boolean>((resolve) => {
            const image = new Image();
            image.onload = () => {
              resolve(true);
            };
            image.onerror = () => {
              resolve(false);
            };
            image.src = src;
          }),
      ),
    ),
  );
  expect(loaded).toEqual([true, true]);
  expect(await violations()).toEqual([]);
  // No service worker keeps the page, and the nonce in it, out of the server's reach.
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);

  const ran = await page.evaluate(() => {
    const script = document.createElement('script');
    script.textContent = 'window.e2eInjected = true;';
    document.head.append(script);
    return (window as unknown as { e2eInjected?: boolean }).e2eInjected === true;
  });
  expect(ran).toBe(false);
});
