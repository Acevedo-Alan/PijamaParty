import { expect, test, type Page } from '@playwright/test';

/** The names of the animations running on an element of the chibi, with how far each one is, in ms. */
async function running(page: Page, selector: string) {
  return page.locator(selector).first().evaluate((element) =>
    element.getAnimations().flatMap((animation) =>
      animation instanceof CSSAnimation
        ? [{ name: animation.animationName, at: Number(animation.currentTime ?? 0) }]
        : [],
    ),
  );
}

test('the chibi hides its eyes from the password without blinking, and goes back to idle with no jump (T-E7-125)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/cuenta/ingresar');
  const sky = page.locator('.auth-sky');
  const hand = page.locator('.auth-sky .chibi-hand-left');
  const restingHand = () => hand.evaluate((element) => getComputedStyle(element).transform);
  await expect(sky).toHaveAttribute('data-mood', 'idle');
  expect((await running(page, '.auth-sky .chibi-eyes-open')).map(({ name }) => name)).toEqual(['chibi-blink']);
  const [breath] = await running(page, '.auth-sky .chibi-breath');
  expect(breath?.name).toBe('chibi-breathe');
  const resting = await restingHand();

  await page.getByLabel('Contraseña', { exact: true }).focus();
  await expect(sky).toHaveAttribute('data-mood', 'password');
  expect(await running(page, '.auth-sky .chibi-eyes-open')).toEqual([]);
  // Its resting place, not the 1.316 it passes through while it bounces.
  await expect.poll(restingHand).toContain('matrix(1.3,');
  // Covered, the eyes stay as they are for longer than a whole blink cycle would take to start.
  const covered = await restingHand();
  await page.waitForTimeout(1_000);
  expect(await restingHand()).toBe(covered);
  // The same breath goes on: it did not start again, which would be a jump.
  const [still] = await running(page, '.auth-sky .chibi-breath');
  expect(still?.name).toBe('chibi-breathe');
  expect(still?.at ?? 0).toBeGreaterThan(breath?.at ?? 0);

  await page.getByLabel('Contraseña', { exact: true }).blur();
  await expect(sky).toHaveAttribute('data-mood', 'idle');
  await expect.poll(restingHand).toBe(resting);
  const [blink] = await running(page, '.auth-sky .chibi-eyes-open');
  // A blink closes the eyes only at 98 % of its 5 s: back from the password they are open.
  expect(blink?.name).toBe('chibi-blink');
  expect(blink?.at ?? 5_000).toBeLessThan(4_800);
  expect((await running(page, '.auth-sky .chibi-breath'))[0]?.at ?? 0).toBeGreaterThan(still?.at ?? 0);
});

test('with reduced motion nothing moves on the sign-in page (T-E7-125)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/cuenta/ingresar');
  await expect(page.locator('.auth-sky')).toBeVisible();
  const names = await page.evaluate(() =>
    document.getAnimations().flatMap((animation) => (animation instanceof CSSAnimation ? [animation.animationName] : [])),
  );
  expect(names).toEqual([]);
});
