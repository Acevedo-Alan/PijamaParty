import { expect, test, type Page } from '@playwright/test';

/** T-E6-30: against the production Caddy image, a tab opened before a deploy whose files are gone. */

const PAGE_FILE = /\/assets\/HelpPages-[^/]+\.js$/;

/** The next page's file is gone until the page is loaded again, as after a deploy; counts those loads. */
async function loseThePageFile(page: Page): Promise<() => number> {
  let loads = 0;
  page.on('request', (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
      loads += 1;
    }
  });
  await page.route(PAGE_FILE, async (route) => {
    // The real answer of Caddy to a file it does not have.
    await (loads === 0 ? route.continue({ url: route.request().url().replace('HelpPages-', 'HelpPages-gone-') }) : route.continue());
  });
  return () => loads;
}

const openHowToBuy = (page: Page) => page.getByRole('contentinfo').locator('a[href="/como-comprar"]').click();

test('a file that is not in the build answers 404 and is not kept, and one that is keeps its year', async ({ request }) => {
  const missing = await request.get('/assets/HelpPages-gone.js');
  expect(missing.status()).toBe(404);
  expect(missing.headers()['cache-control']).toBe('no-store');
  expect(missing.headers()['x-content-type-options']).toBe('nosniff');

  const html = await request.get('/index.html');
  expect(html.headers()['cache-control']).toBe('no-cache');
  const script = /src="(\/assets\/index-[^"]+\.js)"/.exec(await html.text())?.[1] ?? '';
  const built = await request.get(script, { headers: { 'Accept-Encoding': 'br' } });
  expect(built.status()).toBe(200);
  expect(built.headers()['cache-control']).toBe('public, max-age=31536000, immutable');
  expect(built.headers()['content-encoding']).toBe('br');
  // Any other path is still the app's.
  expect((await request.get('/no-existe')).status()).toBe(200);
});

test('given a new build, the next page reloads once and shows', async ({ page }) => {
  await page.goto('/');
  const loads = await loseThePageFile(page);
  await page.route('**/index.html', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<script type="module" src="/assets/index-new.js"></script>' }),
  );

  await openHowToBuy(page);

  await expect(page).toHaveURL(/\/como-comprar$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Cómo comprar' })).toBeVisible();
  expect(loads()).toBe(1);
});

test('given the same build, the error page shows and nothing reloads', async ({ page }) => {
  await page.goto('/');
  const loads = await loseThePageFile(page);

  await openHowToBuy(page);

  await expect(page.getByRole('heading', { level: 1, name: 'Algo salió mal' })).toBeVisible();
  expect(loads()).toBe(0);
});
