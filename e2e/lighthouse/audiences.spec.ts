import { expect, test } from '@playwright/test';

/**
 * T-E7-156: against the production Caddy image (lighthouse/caddy.setup.ts), the addresses of the audiences the shop no
 * longer has go to the pages of the two it has, and those pages have their own link preview and place in the sitemap.
 */

const WHATSAPP = { 'User-Agent': 'WhatsApp/2.24.6.77 A' };

for (const [old, now] of [
  ['/?publico=mujer', '/adultos'],
  ['/?publico=hombre', '/adultos'],
  ['/?publico=unisex', '/adultos'],
  ['/?publico=mujer&publico=hombre', '/adultos'],
  ['/?publico=infantil', '/ninos'],
  ['/?utm_source=ig&publico=infantil&talle=4', '/ninos?talle=4&utm_source=ig'],
  ['/mujer', '/adultos'],
  ['/hombre/?utm_source=ig', '/adultos?utm_source=ig'],
  ['/infantil', '/ninos'],
]) {
  test(`${old} goes to ${now} with a temporary redirect`, async ({ request }) => {
    for (const headers of [{}, WHATSAPP]) {
      const response = await request.get(old!, { maxRedirects: 0, headers });

      expect(response.status()).toBe(302);
      expect(response.headers()['location']).toBe(now);
    }
  });
}

test('the addresses of today are not redirected', async ({ request }) => {
  for (const path of ['/', '/?publico=mujer&publico=infantil', '/?publico=adultos', '/adultos', '/ninos?talle=4', '/categoria/mujer']) {
    const response = await request.get(path, { maxRedirects: 0 });

    expect(response.status(), path).toBe(200);
    expect(await response.text()).toContain('<div id="root"></div>');
  }
});

test('each audience page is in the sitemap and has its link preview', async ({ request }) => {
  const sitemap = await (await request.get('/sitemap.xml')).text();
  for (const [path, title] of [
    ['/adultos', 'Pijamas para adultos'],
    ['/ninos', 'Pijamas para niños'],
  ]) {
    expect(sitemap).toContain(`${path}</loc>`);
    const response = await request.get(path!, { headers: WHATSAPP });
    expect(response.status()).toBe(200);
    expect(response.headers()['vary']).toContain('User-Agent');
    const html = await response.text();
    expect(html).toContain(`<meta property="og:title" content="${title!} | Pijama Party Santa Fe">`);
    expect(html).toMatch(new RegExp(`<meta property="og:url" content="[^"]+${path!}">`));
  }
});
