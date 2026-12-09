import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api/client.ts';
import { es } from '../../i18n/es.ts';
import { cart, cartItem } from '../../test/cartApi.ts';
import { answer, detailOrNoReviews, NO_CART, SHIPPING_RATES_PATH, withHeader } from '../../test/catalogApi.ts';
import { forgetMotionPreference, preferReducedMotion } from '../../test/reducedMotion.ts';
import { renderRoute } from '../../test/renderRoute.tsx';
import productDetailCss from '../catalog/productDetail.css?raw';

// Loaded up front, so the app's MotionProvider is ready before the first tap, as after the first paint.
await import('../../components/motion/motionFeatures.ts');

/** The product page of the pink M pijama (3 in stock), with this cart in the header. */
function stubStore(currentCart: unknown = NO_CART) {
  vi.spyOn(api, 'GET').mockImplementation(withHeader((path: string) =>
    Promise.resolve(path === '/api/cart' ? currentCart : detailOrNoReviews(path))));
}

async function addPinkM() {
  await userEvent.click(await screen.findByRole('radio', { name: 'Rosa' }));
  await userEvent.click(screen.getByRole('button', { name: es.product.addToCart }));
}

const badge = (units: number) =>
  screen.getByRole('button', { name: es.cart.open(units), hidden: true }).querySelector<HTMLElement>('.cart-badge');

const NOT_MOVED = /^(none)?$/;

describe('add to cart motion (E7, D-16)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    forgetMotionPreference();
  });

  it('given a product added from the product page, when the API answers 200, then the cart icon bumps once and the button says "¡Listo! En tu bolsa"', async () => {
    preferReducedMotion(false);
    stubStore();
    vi.spyOn(api, 'POST').mockResolvedValue(cart([cartItem()]));
    renderRoute('/producto/luna', { motion: true });

    await addPinkM();

    // Read while moving: the counter is still bumping, and the panel (downloaded on its first opening) slides in as it appears.
    await waitFor(() => {
      expect(badge(1)?.style.transform).toMatch(/^scale\(/);
    });
    expect((await screen.findByRole('dialog', { name: es.cart.title })).style.transform).toMatch(/^translateX\(/);
    expect(screen.getByRole('button', { name: es.product.added, hidden: true })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: es.product.addToCart, hidden: true })).toBeInTheDocument();
    });
  });

  it('given a rejected add, when the API answers 409, then the cart icon does not bump and the button does not say "Agregado"', async () => {
    preferReducedMotion(false);
    stubStore(cart([cartItem({ quantity: 2 })]));
    vi.spyOn(api, 'POST').mockResolvedValue(
      answer(409, { problem: 'INSUFFICIENT_STOCK', variantId: 'M-Rosa', available: 3 }),
    );
    renderRoute('/producto/luna', { motion: true });
    expect(await screen.findByRole('button', { name: es.cart.open(2) })).toBeInTheDocument();

    await addPinkM();

    expect(await screen.findByText(es.product.onlyLeft(3))).toBeInTheDocument();
    expect(badge(2)?.style.transform ?? '').toMatch(NOT_MOVED);
    expect(screen.queryByRole('button', { name: es.product.added })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('given reduced motion, when the shopper adds a product and the cart opens, then nothing translates or scales', async () => {
    preferReducedMotion(true);
    stubStore();
    vi.spyOn(api, 'POST').mockResolvedValue(cart([cartItem()]));
    renderRoute('/producto/luna', { motion: true });

    await addPinkM();

    const panel = await screen.findByRole('dialog', { name: es.cart.title });
    expect(panel.style.transform).toMatch(NOT_MOVED);
    expect(badge(1)?.style.transform).toMatch(NOT_MOVED);
    const check = screen.getByRole('button', { name: es.product.added, hidden: true }).querySelector('svg');
    expect(check?.style.transform).toMatch(NOT_MOVED);
  });
});

describe('add button morph (E7, D-16)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    forgetMotionPreference();
  });

  it('given an add, when the API answers, then the button says "Agregando…" and then morphs to its done face with a tick', async () => {
    preferReducedMotion(false);
    stubStore();
    vi.spyOn(api, 'POST').mockResolvedValue(cart([cartItem()]));
    renderRoute('/producto/luna', { motion: true });
    await userEvent.click(await screen.findByRole('radio', { name: 'Rosa' }));

    await userEvent.click(screen.getByRole('button', { name: es.product.addToCart }));

    const added = await screen.findByRole('button', { name: es.product.added, hidden: true });
    expect(added).toHaveAttribute('data-state', 'done');
    expect(added.querySelector('.add-cart-check')).toBeInTheDocument();
    // Only the face that shows is read.
    expect(added.querySelector('.add-cart-idle')).toHaveAttribute('aria-hidden', 'true');
    expect(added.querySelector('.add-cart-done')).not.toHaveAttribute('aria-hidden');
  });

  it('given a successful add, when the button is done, then six stars burst around the tick, hidden from screen readers (T-E7-53)', async () => {
    preferReducedMotion(false);
    stubStore();
    vi.spyOn(api, 'POST').mockResolvedValue(cart([cartItem()]));
    renderRoute('/producto/luna', { motion: true });

    await addPinkM();

    const added = await screen.findByRole('button', { name: es.product.added, hidden: true });
    const sparkles = added.querySelector('.add-cart-tick .add-cart-sparkles');
    expect(sparkles).toHaveAttribute('aria-hidden', 'true');
    expect(sparkles?.querySelectorAll('.add-cart-sparkle')).toHaveLength(6);
  });

  it('given the add button styles, when read, then the stars show only without reduced motion and only on a done add (T-E7-53)', () => {
    const shown = /@media \(prefers-reduced-motion: no-preference\) \{\s*\.add-cart\[data-state='done'\] \.add-cart-sparkle \{\s*display: block;/;
    expect(productDetailCss).toMatch(shown);
    expect(/\.add-cart-sparkle \{[^}]*display: none;/.test(productDetailCss)).toBe(true);
  });

  it('given an add, when the button is idle, then it shows the bag, its name and the subtotal, and the subtotal is not part of its name', async () => {
    stubStore();
    renderRoute('/producto/luna', { motion: true });

    await userEvent.click(await screen.findByRole('radio', { name: 'Rosa' }));

    const button = screen.getByRole('button', { name: es.product.addToCart });
    expect(button.querySelector('.add-cart-bag svg')).toBeInTheDocument();
    expect(button.querySelector('.add-cart-total')).toHaveTextContent(/^\$\s25\.000$/);
  });

  it('given a narrow add button with the subtotal, when it shows, then its face stays on one line, "al carrito" leaves the view and its name keeps it (T-E7-87)', async () => {
    stubStore();
    renderRoute('/producto/luna', { motion: true });

    await userEvent.click(await screen.findByRole('radio', { name: 'Rosa' }));

    // The two parts read as the whole name; the second is the one a narrow button hides.
    expect(`${es.product.addToCartShort} ${es.product.addToCartRest}`).toBe(es.product.addToCart);
    const button = screen.getByRole('button', { name: es.product.addToCart });
    expect(button.querySelector('.add-cart-rest')).toHaveTextContent(es.product.addToCartRest);
    // jsdom lays nothing out, so the rules are checked as written: one line, and the purchase row's button a container
    // whose narrow widths hide the rest like .visually-hidden.
    expect(productDetailCss).toMatch(/\.add-cart-face \{[^}]*white-space: nowrap;/);
    expect(productDetailCss).toMatch(/\.pdp-purchase-row \.add-cart \{\s*container-type: inline-size;/);
    expect(productDetailCss).toMatch(
      /@container \(max-width: 249px\) \{\s*\.add-cart-face:has\(\.add-cart-total\) \.add-cart-rest \{[^}]*clip-path: inset\(50%\);/,
    );
  });

  it('given a successful add, when it is done, then the bag and the counter bounce and the panel opens after them', async () => {
    preferReducedMotion(false);
    stubStore();
    vi.spyOn(api, 'POST').mockResolvedValue(cart([cartItem()]));
    renderRoute('/producto/luna', { motion: true });

    await addPinkM();

    await waitFor(() => {
      expect(document.querySelector<HTMLElement>('.cart-bag')?.style.transform).toMatch(/rotate\(/);
    });
    expect(await screen.findByRole('dialog', { name: es.cart.title })).toBeInTheDocument();
  });

  it('given a rejected add, when the API answers 409, then the button shakes (failed) and does not morph', async () => {
    preferReducedMotion(false);
    stubStore(cart([cartItem({ quantity: 2 })]));
    vi.spyOn(api, 'POST').mockResolvedValue(
      answer(409, { problem: 'INSUFFICIENT_STOCK', variantId: 'M-Rosa', available: 3 }),
    );
    renderRoute('/producto/luna', { motion: true });

    await addPinkM();

    expect(await screen.findByText(es.product.onlyLeft(3))).toBeInTheDocument();
    const button = screen.getByRole('button', { name: es.product.addToCart });
    expect(button).toHaveAttribute('data-state', 'failed');
    expect(screen.queryByRole('button', { name: es.product.added })).not.toBeInTheDocument();
  });
});
describe('free-shipping bar motion (E7, D-16)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    forgetMotionPreference();
  });

  /** A $50,000 threshold and this cart, with the panel opened from the header. */
  async function openWithThreshold(currentCart: unknown) {
    vi.spyOn(api, 'GET').mockImplementation(withHeader((path: string) => {
      if (path === SHIPPING_RATES_PATH) {
        return Promise.resolve(answer(200, { zones: [], freeShippingThresholdCents: 5_000_000 }));
      }
      return Promise.resolve(path === '/api/cart' ? currentCart : detailOrNoReviews(path));
    }));
    renderRoute('/producto/luna', { motion: true });
    await userEvent.click(await screen.findByRole('button', { name: /^Carrito/ }));
    return screen.findByRole('dialog', { name: es.cart.title });
  }

  it('given a cart below the threshold, when "+" reaches it, then "¡Tenés envío gratis!" pops in', async () => {
    preferReducedMotion(false);
    const panel = await openWithThreshold(cart([cartItem()]));
    vi.spyOn(api, 'PATCH').mockResolvedValue(cart([cartItem({ quantity: 2 })]));

    await userEvent.click(await within(panel).findByRole('button', { name: es.cart.increase('Pijama Luna') }));

    expect((await within(panel).findByText(es.cart.freeShippingReached)).style.transform).toMatch(/scale\(/);
  });

  it('given a cart already over the threshold, when the panel opens, then the message shows in place', async () => {
    preferReducedMotion(false);
    const panel = await openWithThreshold(cart([cartItem({ quantity: 2 })]));

    expect((await within(panel).findByText(es.cart.freeShippingReached)).style.transform).toMatch(NOT_MOVED);
  });

  it('given reduced motion, when "+" reaches the threshold, then the message does not scale', async () => {
    preferReducedMotion(true);
    const panel = await openWithThreshold(cart([cartItem()]));
    vi.spyOn(api, 'PATCH').mockResolvedValue(cart([cartItem({ quantity: 2 })]));

    await userEvent.click(await within(panel).findByRole('button', { name: es.cart.increase('Pijama Luna') }));

    expect((await within(panel).findByText(es.cart.freeShippingReached)).style.transform).toMatch(NOT_MOVED);
  });
});
