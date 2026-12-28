import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api/client.ts';
import { es } from '../../i18n/es.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import { cart, cartItem } from '../../test/cartApi.ts';
import {
  answer,
  detailImage,
  detailVariant,
  listed,
  NO_CART,
  NO_REVIEWS,
  NO_SHIPPING_RATES,
  product,
  productDetail,
  purchaseInfo,
  queriesTo,
  REVIEWS_PATH,
  SHIPPING_RATES_PATH,
  withHeader,
} from '../../test/catalogApi.ts';
import { forgetMotionPreference, preferReducedMotion } from '../../test/reducedMotion.ts';
import { renderRoute } from '../../test/renderRoute.tsx';
import { clearStoreContact, setStoreContact } from '../../test/storeContact.ts';
import helpCss from '../help/help.css?raw';
import catalogCss from './catalog.css?raw';
import productDetailCss from './productDetail.css?raw';

/** The listing of UC-01, which "Completá tu look" reads (D-08). */
const LISTING_PATH = '/api/catalog/products';

/**
 * Answers the product detail calls in order; the header's cart is empty, the product has no reviews and its category
 * no other product.
 */
function stubDetail(...answers: never[]) {
  const queue: unknown[] = [...answers];
  return vi.spyOn(api, 'GET').mockImplementation(withHeader((path: string) => {
    if (path === '/api/cart') {
      return Promise.resolve(NO_CART);
    }
    if (path === LISTING_PATH) {
      return Promise.resolve(listed([]));
    }
    return Promise.resolve(path === REVIEWS_PATH ? NO_REVIEWS : (purchaseInfo(path) ?? queue.shift()));
  }));
}

const addToCart = () => screen.getByRole('button', { name: es.product.addToCart });

/** An amount as Testing Library reads it: the non-breaking space after the sign becomes a plain one. */
const shown = (cents: number) => formatMoney(cents).replace(/\s/g, ' ');

describe('product detail (UC-03)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    clearStoreContact();
  });

  it('given the store WhatsApp and a picked variant with stock, when the detail shows, then it offers to ask about it there', async () => {
    setStoreContact({ whatsAppNumber: '5493424000000' });
    stubDetail(answer(200, productDetail()));
    renderRoute('/producto/luna');
    const ask = () => screen.queryByRole('link', { name: es.product.whatsAppAskLabel });

    await screen.findByRole('radio', { name: 'Rosa' });
    expect(ask()).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: 'Rosa' }));
    const message = es.product.whatsAppAskMessage(
      'Pijama Luna', 'M', 'Rosa', formatMoney(2_500_000), `${window.location.origin}/producto/luna`,
    );
    expect(ask()).toHaveAttribute('href', `https://wa.me/5493424000000?text=${encodeURIComponent(message)}`);
    expect(ask()).toHaveAttribute('target', '_blank');
    expect(ask()).toHaveTextContent(es.product.whatsAppAsk);

    // Light-blue M has no stock, and its swatch says so in its name.
    await userEvent.click(screen.getByRole('radio', { name: /^Celeste/ }));
    expect(ask()).not.toBeInTheDocument();
  });

  it('given a product whose only color is "Único", when its page opens, then no color shows, only the size is asked for and the question does not name it (T-E1-31)', async () => {
    setStoreContact({ whatsAppNumber: '5493424000000' });
    stubDetail(answer(200, productDetail({
      sizes: ['S', 'M'],
      colors: ['Único'],
      variants: [detailVariant('S', 'Único', 2), detailVariant('M', 'Único', 3)],
    })));
    renderRoute('/producto/luna');

    await screen.findByRole('group', { name: es.product.size });
    expect(screen.queryByRole('group', { name: es.product.color })).not.toBeInTheDocument();
    expect(screen.queryByText(/Único/)).not.toBeInTheDocument();

    await userEvent.click(addToCart());
    expect(screen.getByText(es.product.pickSize)).toBeInTheDocument();
    expect(screen.queryByText(es.product.pickColor)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: 'M' }));
    const ask = screen.getByRole('link', { name: es.product.whatsAppAskLabel });
    expect(decodeURIComponent(ask.getAttribute('href') ?? '')).toContain('talle M (');
  });

  it('given a product with one real color, when its page opens, then the color is a text and sold-out sizes do not name it (T-E1-31)', async () => {
    stubDetail(answer(200, productDetail({
      sizes: ['S', 'M'],
      colors: ['Rosa'],
      variants: [detailVariant('S', 'Rosa', 0), detailVariant('M', 'Rosa', 0)],
    })));
    renderRoute('/producto/luna');

    expect((await screen.findByText(`${es.product.color}:`)).closest('p')).toHaveTextContent('Color: Rosa');
    expect(screen.queryByRole('radio', { name: 'Rosa' })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(es.product.noStockAtAll);
  });

  it('given a store without WhatsApp, when a variant with stock is picked, then there is no WhatsApp question', async () => {
    // An email and no number: once the footer links the email, the contact data has arrived without a WhatsApp.
    setStoreContact({ email: 'hola@example.com' });
    stubDetail(answer(200, productDetail()));
    renderRoute('/producto/luna');

    await screen.findByRole('link', { name: 'hola@example.com' });
    await userEvent.click(await screen.findByRole('radio', { name: 'Rosa' }));
    expect(addToCart()).toBeEnabled();
    expect(screen.queryByRole('link', { name: es.product.whatsAppAskLabel })).not.toBeInTheDocument();
  });

  it('given a listed product, when it opens, then gallery, description, material, season and price are shown', async () => {
    const get = stubDetail(answer(200, productDetail()));

    renderRoute('/producto/luna');

    expect(await screen.findByRole('heading', { level: 1, name: 'Pijama Luna' })).toBeInTheDocument();
    expect(screen.getByText(/^\$\s25\.000$/)).toBeInTheDocument();
    expect(screen.getByText('Pijama largo de algodón.')).toBeInTheDocument();
    expect(screen.getByText('Algodón')).toBeInTheDocument();
    expect(screen.getByText(es.filters.seasons.WINTER)).toBeInTheDocument();
    const main = screen.getByRole('img', { name: 'Pijama Luna, foto 1' });
    expect(main).toHaveAttribute('src', '/media/frente-400.webp');
    expect(main).toHaveAttribute('loading', 'eager');
    expect(main).toHaveAttribute('fetchpriority', 'high');
    expect(get).toHaveBeenCalledWith('/api/catalog/products/{slug}', expect.objectContaining({
      params: { path: { slug: 'luna' } },
    }));
  });

  it('given pink M in stock and light-blue M out of stock, when the detail opens, then only light-blue M is sold out', async () => {
    stubDetail(answer(200, productDetail()));

    renderRoute('/producto/luna');

    const colors = within(await screen.findByRole('group', { name: es.product.color }));
    expect(colors.getByRole('radio', { name: es.product.soldOutOption('Celeste') })).toBeInTheDocument();
    expect(colors.getByRole('radio', { name: 'Rosa' })).toBeInTheDocument();
    expect(screen.getByText('Talle M').querySelector('.size-check')).not.toBeNull();
  });

  it('given both size and color picked with stock, when shown, then the exact stock shows and buying is enabled', async () => {
    stubDetail(answer(200, productDetail()));
    renderRoute('/producto/luna');

    await userEvent.click(await screen.findByRole('radio', { name: 'Rosa' }));

    expect(screen.getByRole('status')).toHaveTextContent('¡Últimas 3!');
    expect(addToCart()).toBeEnabled();
  });

  it('given only the size picked, when the buy button is pressed, then nothing is added, it asks for a color and the focus moves to the colors', async () => {
    stubDetail(answer(200, productDetail()));
    const post = vi.spyOn(api, 'POST');
    renderRoute('/producto/luna');
    expect(await screen.findByText('Talle M')).toBeInTheDocument();
    expect(screen.queryByText(es.product.pickColor)).not.toBeInTheDocument();

    await userEvent.click(addToCart());

    expect(post).not.toHaveBeenCalled();
    const colors = screen.getByRole('group', { name: es.product.color });
    expect(colors).toHaveAccessibleDescription(es.product.pickColor);
    expect(within(colors).getByRole('radio', { name: 'Rosa' })).toHaveFocus();
    expect(screen.queryByText(es.product.pickSize)).not.toBeInTheDocument();

    await userEvent.click(within(colors).getByRole('radio', { name: 'Rosa' }));

    expect(screen.queryByText(es.product.pickColor)).not.toBeInTheDocument();
  });

  it('given no size and no color picked, when the buy button is pressed, then both are asked for and the focus moves to the sizes; picking a size clears its message (T-E7-36)', async () => {
    stubDetail(answer(200, productDetail({
      sizes: ['S', 'M'],
      variants: [detailVariant('S', 'Rosa', 2), detailVariant('M', 'Rosa', 3), detailVariant('M', 'Celeste', 1)],
    })));
    const post = vi.spyOn(api, 'POST');
    renderRoute('/producto/luna');
    await screen.findByRole('heading', { level: 1, name: 'Pijama Luna' });

    await userEvent.click(addToCart());

    expect(post).not.toHaveBeenCalled();
    const sizes = screen.getByRole('group', { name: es.product.size });
    expect(sizes).toHaveAccessibleDescription(es.product.pickSize);
    expect(screen.getByRole('group', { name: es.product.color })).toHaveAccessibleDescription(es.product.pickColor);
    expect(within(sizes).getByRole('radio', { name: 'S' })).toHaveFocus();

    await userEvent.click(within(sizes).getByRole('radio', { name: 'S' }));

    expect(screen.queryByText(es.product.pickSize)).not.toBeInTheDocument();
    expect(screen.getByText(es.product.pickColor)).toBeInTheDocument();
  });

  it('given no size picked, when the buy button is pressed twice, then each press shakes the sizes, outlines those with stock and asks the phone to vibrate (T-E7-74)', async () => {
    stubDetail(answer(200, productDetail({
      sizes: ['S', 'M', 'L'],
      variants: [detailVariant('S', 'Rosa', 2), detailVariant('M', 'Rosa', 3), detailVariant('L', 'Rosa', 0)],
    })));
    const vibrate = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrate });
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
    renderRoute('/producto/luna');
    await screen.findByRole('heading', { level: 1, name: 'Pijama Luna' });
    const sizes = screen.getByRole('group', { name: es.product.size });
    expect(sizes).not.toHaveAttribute('data-nudge');

    await userEvent.click(addToCart());

    expect(sizes).toHaveClass('is-missing');
    expect(sizes).toHaveAttribute('data-nudge', 'odd');
    expect(vibrate).toHaveBeenCalledWith([30, 40, 30]);
    expect(scroll).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' });

    await userEvent.click(addToCart());

    expect(sizes).toHaveAttribute('data-nudge', 'even');
    expect(vibrate).toHaveBeenCalledTimes(2);

    await userEvent.click(within(sizes).getByRole('radio', { name: 'S' }));
    expect(sizes).not.toHaveClass('is-missing');
    Reflect.deleteProperty(navigator, 'vibrate');
  });

  it('given reduced motion and a browser without vibration, when the buy button is pressed without a size, then the sizes come into view at once and nothing breaks (T-E7-74)', async () => {
    preferReducedMotion(true);
    stubDetail(answer(200, productDetail({
      sizes: ['S', 'M'],
      variants: [detailVariant('S', 'Rosa', 2), detailVariant('M', 'Rosa', 3)],
    })));
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
    renderRoute('/producto/luna');
    await screen.findByRole('heading', { level: 1, name: 'Pijama Luna' });

    await userEvent.click(addToCart());

    expect(scroll).toHaveBeenCalledWith({ block: 'center', behavior: 'auto' });
    expect(screen.getByText(es.product.pickSize)).toBeInTheDocument();
    forgetMotionPreference();
  });

  it('given the shake of a missing pick, when its styles are read, then it moves only without reduced motion and only sideways (T-E7-74)', () => {
    const [, moving = ''] = /@media \(prefers-reduced-motion: no-preference\) \{\s*\.option-group\[data-nudge='odd'\]([\s\S]*?)\n\}/.exec(productDetailCss) ?? [];
    expect(moving).toContain('pick-shake-odd 320ms');
    expect(moving).toContain('pick-shake-even 320ms');
    expect(productDetailCss).toMatch(/\.option-group\.is-missing \.size-option:not\(\.sold-out\) \{\s*border-color: var\(--danger\);/);
    expect(productDetailCss).toMatch(/@keyframes pick-shake-odd \{[^}]*translateX\(-4px\)/);
  });

  it('given sizes S, M and L with stock in M only, when the product page opens, then M starts picked (T-E7-74)', async () => {
    stubDetail(answer(200, productDetail({
      sizes: ['S', 'M', 'L'],
      colors: ['Rosa'],
      variants: [detailVariant('S', 'Rosa', 0), detailVariant('M', 'Rosa', 3), detailVariant('L', 'Rosa', 0)],
    })));
    renderRoute('/producto/luna');

    expect(await screen.findByRole('radio', { name: 'M' })).toBeChecked();
    expect(screen.getByRole('status')).toHaveTextContent('¡Últimas 3!');
  });

  it.each([
    ['Único', 'Talle único'],
    ['unico', 'Talle único'],
    ['2', 'Talle 2'],
    ['Infantil/Adulto', 'Talle único · Infantil/Adulto'],
  ])('given the only size %s with stock, when the product page opens, then it is the label "%s", not a button, and it is what is added (T-E7-126)', async (size, label) => {
    stubDetail(answer(200, productDetail({ sizes: [size], colors: ['Rosa'], variants: [detailVariant(size, 'Rosa', 9)] })));
    const post = vi.spyOn(api, 'POST').mockResolvedValue(answer(200, { items: [] }));
    renderRoute('/producto/luna');

    const only = await screen.findByText(label);
    expect(only.querySelector('.size-check')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(es.product.available(9));

    await userEvent.click(addToCart());
    expect(post).toHaveBeenCalledOnce();
    expect(JSON.stringify(post.mock.calls[0])).toContain(detailVariant(size, 'Rosa', 9).id);
  });

  it('given the only size sold out, when the product page opens, then its label has no tick and nothing can be bought (T-E7-126)', async () => {
    stubDetail(answer(200, productDetail({ sizes: ['Único'], colors: ['Rosa'], variants: [detailVariant('Único', 'Rosa', 0)] })));
    renderRoute('/producto/luna');

    expect((await screen.findByText('Talle único')).querySelector('.size-check')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent(es.product.noStockAtAll);
    expect(screen.queryByRole('button', { name: es.product.addToCart })).not.toBeInTheDocument();
  });

  it('given every size sold out, when the product opens, then it says so and only offers to ask in WhatsApp whether it will be back (T-E7-137)', async () => {
    setStoreContact({ whatsAppNumber: '5493424000000' });
    stubDetail(answer(200, productDetail({
      sizes: ['S', 'M'],
      colors: ['Rosa', 'Celeste'],
      variants: ['S', 'M'].flatMap((size) => [detailVariant(size, 'Rosa', 0), detailVariant(size, 'Celeste', 0)]),
    })));
    renderRoute('/producto/luna');

    const ask = await screen.findByRole('link', { name: es.product.restockAskLabel });
    expect(ask).toHaveTextContent('Consultar reposición por WhatsApp');
    const message = `Hola, ¿va a volver a haber stock de Pijama Luna? ${window.location.origin}/producto/luna`;
    expect(ask).toHaveAttribute('href', `https://wa.me/5493424000000?text=${encodeURIComponent(message)}`);
    expect(screen.getByRole('status')).toHaveTextContent('Sin stock por ahora');
    expect(screen.queryByRole('button', { name: es.product.addToCart })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: es.product.moreUnits })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: es.product.shipping })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: es.product.whatsAppAskLabel })).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Talle S, agotado' })).toBeDisabled();
    // A color can still be picked to see its photos: the note stays the same.
    await userEvent.click(screen.getByRole('radio', { name: es.product.soldOutOption('Rosa') }));
    expect(screen.getByRole('status')).toHaveTextContent('Sin stock por ahora');
  });

  it('given every size sold out in a store without WhatsApp, when the product opens, then it says there is no stock and offers nothing (T-E7-137)', async () => {
    stubDetail(answer(200, productDetail({ sizes: ['M'], colors: ['Rosa'], variants: [detailVariant('M', 'Rosa', 0)] })));
    renderRoute('/producto/luna');

    expect(await screen.findByText(es.product.noStockAtAll)).toBeInTheDocument();
    await waitFor(() => {
      expect(document.querySelector('.pdp-restock')).toBeNull();
    });
  });

  it('given only some sizes sold out, when the product opens, then it sells as always and the sold-out one is disabled with one soft diagonal (T-E7-137)', async () => {
    setStoreContact({ whatsAppNumber: '5493424000000' });
    stubDetail(answer(200, productDetail({
      sizes: ['4', '6', '8'],
      colors: ['Rosa'],
      variants: [detailVariant('4', 'Rosa', 3), detailVariant('6', 'Rosa', 0), detailVariant('8', 'Rosa', 5)],
    })));
    renderRoute('/producto/luna');

    const soldOut = await screen.findByRole('radio', { name: 'Talle 6, agotado' });
    expect(soldOut).toBeDisabled();
    expect(addToCart()).toBeEnabled();
    expect(screen.getByRole('button', { name: es.product.moreUnits })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: es.product.shipping })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: es.product.restockAskLabel })).not.toBeInTheDocument();
    const [style = ''] = /\.chip\.size-option\.sold-out \{[^}]*\}/.exec(productDetailCss) ?? [];
    expect(style).toMatch(/linear-gradient\(\s*to top right/);
    // The number stays readable: neither struck through nor faded with its box.
    expect(style).toContain('color: var(--ink-soft);');
    expect(style).not.toMatch(/line-through|opacity/);
  });

  it('given one unit left of the only size, when the product page opens, then the stock line says it is the last one after a dot for the eyes only (T-E7-77)', async () => {
    stubDetail(answer(200, productDetail({
      sizes: ['2'],
      colors: ['Rosa'],
      variants: [detailVariant('2', 'Rosa', 1)],
    })));
    renderRoute('/producto/luna');

    const line = await screen.findByText(es.product.available(1));
    expect(line).toHaveTextContent('Última unidad disponible');
    expect(line.closest('[role="status"]')).not.toBeNull();
    expect(line.querySelector('.stock-dot')).toHaveAttribute('aria-hidden', 'true');
    expect(productDetailCss).toMatch(/\.stock-last \{[^}]*color: var\(--accent-text\);/);
    expect(productDetailCss).toMatch(/\.stock-dot \{[^}]*background: var\(--accent\);/);
  });

  it('given "Consultar por WhatsApp", when its styles are read, then it is cream with a rose edge and the WhatsApp drawing in its green, and promises no answer time (T-E7-126)', async () => {
    setStoreContact({ whatsAppNumber: '5493424000000' });
    stubDetail(answer(200, productDetail()));
    renderRoute('/producto/luna');

    await userEvent.click(await screen.findByRole('radio', { name: 'Rosa' }));

    const ask = screen.getByRole('link', { name: es.product.whatsAppAskLabel });
    expect(ask.querySelector('svg.whatsapp-glyph')).toHaveAttribute('aria-hidden', 'true');
    expect(productDetailCss).toMatch(/\.pdp-whatsapp \{[^}]*border: 1px solid var\(--rose\);[^}]*border-radius: var\(--radius-s\);/);
    expect(productDetailCss).toMatch(/\.pdp-whatsapp-icon \{[^}]*color: var\(--whatsapp\);/);
    expect(screen.queryByText(es.product.whatsAppReplyTime)).not.toBeInTheDocument();
  });

  it('given a color sold out in every size, when it is picked after pressing the buy button, then there is nothing to add, the stock note says why and no size is asked for (T-E7-36)', async () => {
    stubDetail(answer(200, productDetail({
      sizes: ['S', 'M'],
      variants: [
        detailVariant('S', 'Rosa', 2),
        detailVariant('M', 'Rosa', 3),
        detailVariant('S', 'Celeste', 0),
        detailVariant('M', 'Celeste', 0),
      ],
    })));
    renderRoute('/producto/luna');
    await screen.findByRole('heading', { level: 1, name: 'Pijama Luna' });

    await userEvent.click(addToCart());
    expect(screen.getByText(es.product.pickSize)).toBeInTheDocument();
    const celeste = screen.getByRole('radio', { name: es.product.soldOutOption('Celeste') });
    await userEvent.click(celeste);

    expect(addToCart()).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent(es.product.noStockInColor);
    expect(screen.queryByText(es.product.pickSize)).not.toBeInTheDocument();
    // The diagonal line of a sold-out swatch hangs on this class (productDetail.css).
    expect(celeste.closest('.swatch-option')).toHaveClass('sold-out');
  });

  it('given a combination with available stock 0, when selected, then the buy button is disabled', async () => {
    stubDetail(answer(200, productDetail()));
    renderRoute('/producto/luna');
    await userEvent.click(await screen.findByRole('radio', { name: 'Rosa' }));

    await userEvent.click(screen.getByRole('radio', { name: es.product.soldOutOption('Celeste') }));

    expect(screen.getByText('Talle M').querySelector('.size-check')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent(es.product.noStockInColor);
    expect(addToCart()).toBeDisabled();
  });

  it('given the detail open, when the color changes, then the price follows the variant and its photos come first', async () => {
    stubDetail(answer(200, productDetail({
      variants: [detailVariant('M', 'Rosa', 3, 2_500_000), detailVariant('M', 'Celeste', 2, 2_800_000)],
    })));
    renderRoute('/producto/luna');

    await userEvent.click(await screen.findByRole('radio', { name: 'Rosa' }));
    // The button repeats the price as its subtotal, so the price is read where the page shows it.
    const shownPrice = () => document.querySelector('.pdp-card > .pdp-price');
    expect(shownPrice()).toHaveTextContent(/^\$\s25\.000$/);
    expect(screen.getByRole('img', { name: 'Pijama Luna, Rosa, foto 1' })).toHaveAttribute('src', '/media/rosa-400.webp');

    await userEvent.click(screen.getByRole('radio', { name: 'Celeste' }));
    expect(shownPrice()).toHaveTextContent(/^\$\s28\.000$/);
    expect(screen.getByRole('img', { name: 'Pijama Luna, Celeste, foto 1' }))
      .toHaveAttribute('src', '/media/celeste-400.webp');
  });

  it('given a color with photos of its own, when it is picked, then a screen reader hears that its photos come first (T-E6-25)', async () => {
    stubDetail(answer(200, productDetail({
      images: [
        detailImage('frente', null),
        detailImage('rosa', 'Rosa'),
        detailImage('rosa-espalda', 'Rosa'),
        detailImage('rosa-detalle', 'Rosa'),
      ],
      variants: [detailVariant('M', 'Rosa', 3), detailVariant('M', 'Celeste', 2)],
    })));
    renderRoute('/producto/luna');
    await screen.findByRole('radio', { name: 'Rosa' });
    const notice = () => document.querySelector('.pdp-layout > [aria-live="polite"]');
    expect(notice()).toHaveTextContent(/^$/);

    await userEvent.click(screen.getByRole('radio', { name: 'Rosa' }));
    expect(notice()).toHaveTextContent(es.product.colorPhotos('Rosa', 3));

    await userEvent.click(screen.getByRole('radio', { name: 'Celeste' }));
    expect(notice()).toHaveTextContent(/^$/);
  });

  it('given several photos, when a thumbnail is chosen, then it becomes the main photo with its placeholder', async () => {
    stubDetail(answer(200, productDetail({ images: [detailImage('frente', null), detailImage('espalda', null)] })));
    renderRoute('/producto/luna');

    await userEvent.click(await screen.findByRole('button', { name: es.product.showPhoto(2) }));

    const main = screen.getByRole('img', { name: 'Pijama Luna, foto 2' });
    expect(main).toHaveAttribute('src', '/media/espalda-400.webp');
    expect(main.closest('.ph')).not.toHaveClass('loaded');
    expect(screen.getByRole('button', { name: es.product.showPhoto(2) })).toHaveAttribute('aria-pressed', 'true');
  });

  it('given several photos, when the main photo is swiped or the arrow keys are pressed, then it slides to the next one', async () => {
    // jsdom has no pointer capture.
    HTMLElement.prototype.setPointerCapture = vi.fn();
    stubDetail(answer(200, productDetail({ images: [detailImage('frente', null), detailImage('espalda', null)] })));
    renderRoute('/producto/luna');
    const enlarge = await screen.findByRole('button', { name: es.product.enlargePhoto });

    fireEvent.pointerDown(enlarge, { pointerId: 1, clientX: 300, clientY: 100 });
    fireEvent.pointerMove(enlarge, { pointerId: 1, clientX: 200, clientY: 105 });
    fireEvent.pointerUp(enlarge, { pointerId: 1, clientX: 120, clientY: 105 });
    fireEvent.click(enlarge);

    expect(screen.getByRole('img', { name: 'Pijama Luna, foto 2' })).toHaveAttribute('src', '/media/espalda-400.webp');
    expect(screen.getByRole('button', { name: es.product.showPhoto(2) })).toHaveAttribute('aria-pressed', 'true');
    // The click that ends the drag does not open the enlarged view.
    expect(screen.queryByRole('dialog', { name: es.product.enlarged })).not.toBeInTheDocument();

    enlarge.focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByRole('button', { name: es.product.showPhoto(1) })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('img', { name: 'Pijama Luna, foto 2' })).not.toBeInTheDocument();
  });

  it('given the enlarged view, when moving to the next photo and pressing it, then it counts, zooms and stays the main photo', async () => {
    stubDetail(answer(200, productDetail({ images: [detailImage('frente', null), detailImage('espalda', null)] })));
    renderRoute('/producto/luna');
    await userEvent.click(await screen.findByRole('button', { name: es.product.enlargePhoto }));
    const view = within(screen.getByRole('dialog', { name: es.product.enlarged }));
    expect(view.getByText(es.product.photoCount(1, 2))).toBeInTheDocument();
    expect(view.getByRole('button', { name: es.product.previousPhoto })).toBeDisabled();

    await userEvent.click(view.getByRole('button', { name: es.product.nextPhoto }));

    const photo = view.getByRole('img', { name: 'Pijama Luna, foto 2' });
    expect(photo).toHaveAttribute('src', '/media/espalda-1200.webp');
    expect(view.getByText(es.product.photoCount(2, 2))).toBeInTheDocument();
    await userEvent.click(photo);
    expect(photo).toHaveStyle({ transform: 'scale(2)' });
    await userEvent.click(photo);
    expect(photo).not.toHaveStyle({ transform: 'scale(2)' });

    // WCAG 2.1.1: the zoom button does what pressing the photo does, so a keyboard can zoom too
    const zoomButton = view.getByRole('button', { name: es.product.zoomPhoto });
    expect(zoomButton).toHaveAttribute('aria-pressed', 'false');
    zoomButton.focus();
    await userEvent.keyboard('{Enter}');
    expect(zoomButton).toHaveAttribute('aria-pressed', 'true');
    expect(photo).toHaveStyle({ transform: 'scale(2)' });
    await userEvent.keyboard('{Enter}');
    expect(zoomButton).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(view.getByRole('button', { name: es.product.closeEnlarged }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: es.product.enlarged })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: es.product.showPhoto(2) })).toHaveAttribute('aria-pressed', 'true');
  });

  it('given a slug that does not exist, when opened, then a 404 page with a link to the shop is shown', async () => {
    stubDetail(answer(404, { status: 404 }));

    renderRoute('/producto/no-existe');

    expect(await screen.findByRole('heading', { level: 1, name: es.notFound.title })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: es.notFound.backToStore })).toHaveAttribute('href', '/');
  });

  it('given the detail fails to load, when retried, then the product shows', async () => {
    stubDetail(answer(500), answer(200, productDetail()));
    renderRoute('/producto/luna');

    await userEvent.click(await screen.findByRole('button', { name: es.product.retry }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Pijama Luna' })).toBeInTheDocument();
  });

  it('given the reviews hidden in the store, when a product with approved reviews opens, then no rating, reviews nor review form shows', async () => {
    const get = vi.spyOn(api, 'GET').mockImplementation(withHeader((path: string) => {
      if (path === '/api/cart') {
        return Promise.resolve(NO_CART);
      }
      if (path === LISTING_PATH) {
        return Promise.resolve(listed([]));
      }
      if (path === REVIEWS_PATH) {
        return Promise.resolve(answer(200, { average: 4.5, count: 2, reviews: [] }));
      }
      return Promise.resolve(purchaseInfo(path) ?? answer(200, productDetail()));
    }));

    renderRoute('/producto/luna');

    await screen.findByRole('heading', { level: 1, name: 'Pijama Luna' });
    expect(screen.queryByRole('region', { name: es.reviews.product.title })).toBeNull();
    expect(screen.queryByRole('heading', { name: es.reviews.mine.title })).toBeNull();
    expect(queriesTo(get, REVIEWS_PATH)).toHaveLength(0);
    const data = document.querySelector('script[type="application/ld+json"]')?.textContent ?? '';
    expect(JSON.parse(data)).not.toHaveProperty('aggregateRating');
  });
});

describe('size guide on the product page (RNF-31.5)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given a category with a guide, when one of its products opens, then the guide shows the columns, the rows in order and the note', async () => {
    stubDetail(answer(200, productDetail({
      sizes: ['S', 'M'],
      variants: [detailVariant('S', 'Rosa', 3), detailVariant('M', 'Rosa', 3)],
      sizeGuide: {
        columns: ['Busto (cm)', 'Cintura (cm)'],
        rows: [
          { size: 'M', values: ['88–93', '70–75'] },
          { size: 'S', values: ['83–87', ''] },
        ],
        note: 'Medí sobre la ropa interior.',
      },
    })));

    renderRoute('/producto/luna');

    const link = await screen.findByRole('button', { name: es.product.openSizeGuide });
    // The link sits beside the size label without becoming part of the group's name (T-E7-36).
    expect(within(screen.getByRole('group', { name: es.product.size })).getByRole('button', { name: es.product.openSizeGuide })).toBe(link);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    await userEvent.click(link);
    const dialog = within(screen.getByRole('dialog', { name: es.product.sizeGuide }));
    const table = within(dialog.getByRole('table'));
    // T-E7-80: " (cm)" leaves the names for one line above the table.
    expect(table.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      es.product.size,
      'Busto',
      'Cintura',
    ]);
    expect(dialog.getByText(es.product.allInCentimeters)).toBeInTheDocument();
    expect(table.getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual(['M', 'S']);
    const small = table.getAllByRole('row')[2];
    expect(small === undefined ? [] : within(small).getAllByRole('cell').map((cell) => cell.textContent)).toEqual([
      '83–87',
      es.product.noMeasure,
    ]);
    expect(screen.getByText('Medí sobre la ropa interior.')).toBeVisible();

    await userEvent.click(dialog.getByRole('button', { name: es.product.closeSizeGuide }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: es.product.sizeGuide })).not.toBeInTheDocument();
    });
    expect(link).toHaveFocus();
  });

  /** A guide of adults' letters and kids' numbers: "Edad" only for kids, "Largo pantalón" only for adults. */
  const MIXED = {
    columns: ['Edad', 'Pecho (cm)', 'Largo pantalón (cm)'],
    rows: [
      { size: 'S', values: ['', '84–88', '98'] },
      { size: 'M', values: ['', '89–93', '100'] },
      { size: '4', values: ['3–4 años', '56', ''] },
      { size: '6', values: ['5–6 años', '60', ''] },
    ],
    note: null,
  };

  async function openGuide() {
    await userEvent.click(await screen.findByRole('button', { name: es.product.openSizeGuide }));
    return within(within(screen.getByRole('dialog', { name: es.product.sizeGuide })).getByRole('table'));
  }

  it('given a kids’ product in 6 and 4 and a guide with adults too, when its guide opens, then only its rows and columns with values show (T-E7-80)', async () => {
    stubDetail(answer(200, productDetail({
      sizes: ['6', '4'],
      variants: [detailVariant('6', 'Rosa', 3), detailVariant('4', 'Rosa', 3)],
      sizeGuide: MIXED,
    })));
    renderRoute('/producto/luna');

    const table = await openGuide();

    expect(table.getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual(['4', '6']);
    expect(table.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([es.product.size, 'Edad', 'Pecho']);
    expect(table.getByRole('cell', { name: '3–4 años' })).toBeInTheDocument();
  });

  it('given a product in sizes the guide does not list, when its guide opens, then every row shows (T-E7-80)', async () => {
    stubDetail(answer(200, productDetail({ sizes: ['Único'], variants: [detailVariant('Único', 'Rosa', 3)], sizeGuide: MIXED })));
    renderRoute('/producto/luna');

    const table = await openGuide();

    expect(table.getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual(['S', 'M', '4', '6']);
    expect(table.getAllByRole('columnheader')).toHaveLength(4);
  });

  it('given sizes loaded as 14, 16, 4, when the product page opens, then the sizes read 4, 14, 16 (T-E7-80)', async () => {
    stubDetail(answer(200, productDetail({
      sizes: ['14', '16', '4'],
      variants: [detailVariant('14', 'Rosa', 3), detailVariant('16', 'Rosa', 3), detailVariant('4', 'Rosa', 3)],
    })));
    renderRoute('/producto/luna');

    const sizes = within(await screen.findByRole('group', { name: es.product.size }));

    expect(sizes.getAllByRole('radio').map((radio) => radio.getAttribute('value'))).toEqual(['4', '14', '16']);
  });

  it('given two photos marked as size tables and no guide, when the link is pressed, then it shows one, goes to the other and the gallery keeps them last (T-E1-33, T-E7-122)', async () => {
    const table = (name: string) => ({ ...detailImage(name, null), sizeTable: true });
    stubDetail(answer(200, productDetail({ images: [detailImage('frente', null), table('tabla'), table('tabla-2')] })));
    renderRoute('/producto/luna');

    const link = await screen.findByRole('button', { name: es.product.openSizeGuide });
    // The large files load with the dialog, not with the page.
    expect(document.querySelector('[src="/media/tabla-1200.webp"]')).toBeNull();
    await userEvent.click(link);

    const dialog = within(screen.getByRole('dialog', { name: es.product.sizeGuide }));
    expect(dialog.getByRole('img', { name: es.product.sizeTableAlt('Pijama Luna', 1, 2) })).toHaveAttribute('src', '/media/tabla-1200.webp');
    await userEvent.click(dialog.getByRole('button', { name: es.product.nextPhoto }));
    expect(dialog.getByRole('img', { name: es.product.sizeTableAlt('Pijama Luna', 2, 2) })).toHaveAttribute('src', '/media/tabla-2-1200.webp');
    expect(dialog.getByRole('button', { name: es.product.zoomPhoto })).toHaveAttribute('aria-pressed', 'false');
    expect(dialog.queryByRole('table')).not.toBeInTheDocument();
    const data = JSON.parse(document.querySelector('script[type="application/ld+json"]')?.textContent ?? '') as { image: string[] };
    expect(data.image).toHaveLength(1);
  });

  it('given the photo of the size table does not load, when the dialog is open, then it says so and can be asked again (T-E7-122)', async () => {
    stubDetail(answer(200, productDetail({ images: [{ ...detailImage('tabla', null), sizeTable: true }] })));
    renderRoute('/producto/luna');
    await userEvent.click(await screen.findByRole('button', { name: es.product.openSizeGuide }));
    const dialog = within(screen.getByRole('dialog', { name: es.product.sizeGuide }));

    fireEvent.error(dialog.getByRole('img', { name: es.product.sizeTableAlt('Pijama Luna', 1, 1) }));
    expect(dialog.getByRole('alert')).toHaveTextContent(es.product.photoError);
    await userEvent.click(dialog.getByRole('button', { name: es.product.retry }));

    expect(dialog.getByRole('img', { name: es.product.sizeTableAlt('Pijama Luna', 1, 1) })).toBeInTheDocument();
  });

  it('given only a photo of the size table, when the product opens, then the gallery has no photo and the link shows (T-E1-33)', async () => {
    stubDetail(answer(200, productDetail({ images: [{ ...detailImage('tabla', null), sizeTable: true }] })));
    renderRoute('/producto/luna');

    expect(await screen.findByRole('button', { name: es.product.openSizeGuide })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: es.product.noPhoto })).toBeInTheDocument();
  });

  it('given a category without a guide, when one of its products opens, then no size guide link is shown', async () => {
    stubDetail(answer(200, productDetail()));

    renderRoute('/producto/luna');

    expect(await screen.findByRole('heading', { level: 1, name: 'Pijama Luna' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: es.product.openSizeGuide })).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});

/** The product page with these shipping rates, this product and this first page of its category. */
function stubPage(rates: unknown = NO_SHIPPING_RATES, detail = productDetail(), category: unknown = listed([])) {
  return vi.spyOn(api, 'GET').mockImplementation(withHeader((path: string) => {
    if (path === '/api/cart') {
      return Promise.resolve(NO_CART);
    }
    if (path === LISTING_PATH) {
      return Promise.resolve(category);
    }
    if (path === SHIPPING_RATES_PATH) {
      return Promise.resolve(rates);
    }
    return Promise.resolve(path === REVIEWS_PATH ? NO_REVIEWS : (purchaseInfo(path) ?? answer(200, detail)));
  }));
}

/** Replaces IntersectionObserver; the returned function tells every observer where the add button is. */
function stubIntersections() {
  const callbacks: IntersectionObserverCallback[] = [];
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: IntersectionObserverCallback) {
      callbacks.push(callback);
    }

    observe() {
      // The test reports the intersections.
    }

    disconnect() {
      // Nothing to release.
    }
  });
  return ({ isIntersecting, top }: { isIntersecting: boolean; top: number }) => {
    act(() => {
      for (const callback of callbacks) {
        callback([{ isIntersecting, boundingClientRect: { top } }] as never, {} as never);
      }
    });
  };
}

/** A screen of 1024 px or more (jsdom has no matchMedia, which reads as a phone). */
function stubComputer() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(min-width: 1024px)',
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

const stickyBar = () => document.querySelector<HTMLElement>('.pdp-sticky-cta');

describe('product page as in the prototype (E7, changes to UC-03)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('given a product, when it opens, then the breadcrumbs lead home and to its category and end at the product', async () => {
    stubPage();

    renderRoute('/producto/luna');

    const crumbs = within(await screen.findByRole('navigation', { name: es.product.breadcrumbs }));
    expect(crumbs.getByRole('link', { name: es.product.home })).toHaveAttribute('href', '/');
    expect(crumbs.getByRole('link', { name: 'Pijamas largos' })).toHaveAttribute('href', '/categoria/pijamas-largos');
    expect(crumbs.getByText('Pijama Luna').closest('li')).toHaveAttribute('aria-current', 'page');
    // The breadcrumbs are the only way back (UC-03).
    expect(screen.queryByRole('link', { name: 'Volver al catálogo' })).not.toBeInTheDocument();
  });

  it('given the breadcrumbs, when read, then Inicio carries a hidden house and its word, and no separator is text (T-E7-51)', async () => {
    stubPage();

    renderRoute('/producto/luna');

    const crumbs = await screen.findByRole('navigation', { name: es.product.breadcrumbs });
    const home = within(crumbs).getByRole('link', { name: es.product.home });
    expect(home.querySelector('svg.breadcrumbs-home-icon')).toHaveAttribute('aria-hidden', 'true');
    expect(home.querySelector('.breadcrumbs-home-text')).toHaveTextContent(es.product.home);
    expect(crumbs).toHaveTextContent(`${es.product.home}Pijamas largosPijama Luna`);
  });

  it('given the main photo, when pressed, then the enlarged view shows its 1200 px file and closes again', async () => {
    stubPage();
    renderRoute('/producto/luna');

    await userEvent.click(await screen.findByRole('button', { name: es.product.enlargePhoto }));

    const view = within(screen.getByRole('dialog', { name: es.product.enlarged }));
    expect(view.getByRole('img', { name: 'Pijama Luna, foto 1' })).toHaveAttribute('src', '/media/frente-1200.webp');
    await userEvent.click(view.getByRole('button', { name: es.product.closeEnlarged }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: es.product.enlarged })).not.toBeInTheDocument();
    });
  });

  it('given colors with a tone, when one is picked, then they show as swatches and its name shows next to "Color"', async () => {
    stubPage();
    renderRoute('/producto/luna');

    const colors = await screen.findByRole('group', { name: es.product.color });
    await userEvent.click(within(colors).getByRole('radio', { name: 'Rosa' }));

    expect(colors.querySelectorAll('.swatch')).toHaveLength(2);
    expect(within(colors).getByText(': Rosa')).toBeInTheDocument();
  });

  it('given a product page, when quantity 2 is chosen and added, then the cart gets 2 units of that variant', async () => {
    stubPage();
    const post = vi.spyOn(api, 'POST').mockResolvedValue(cart([cartItem({ quantity: 2 })]));
    renderRoute('/producto/luna');
    await userEvent.click(await screen.findByRole('radio', { name: 'Rosa' }));

    await userEvent.click(screen.getByRole('button', { name: es.product.moreUnits }));
    await userEvent.click(addToCart());

    expect(post).toHaveBeenCalledWith('/api/cart/items', { body: { variantId: 'M-Rosa', quantity: 2 } });
  });

  it('given the available stock, when the quantity is raised or typed past it, then it stops at the stock', async () => {
    stubPage();
    renderRoute('/producto/luna');
    await userEvent.click(await screen.findByRole('radio', { name: 'Rosa' }));
    const more = screen.getByRole('button', { name: es.product.moreUnits });

    await userEvent.click(more);
    await userEvent.click(more);

    const field = screen.getByRole('spinbutton', { name: es.product.quantity });
    expect(field).toHaveValue(3);
    expect(more).toBeDisabled();
    await userEvent.clear(field);
    await userEvent.type(field, '9');
    await userEvent.tab();
    expect(field).toHaveValue(3);
  });

  it('given a quantity above the available stock, when added, then the UC-08 stock message shows', async () => {
    stubPage();
    vi.spyOn(api, 'POST').mockResolvedValue(
      answer(409, { problem: 'INSUFFICIENT_STOCK', variantId: 'M-Rosa', available: 1 }),
    );
    renderRoute('/producto/luna');
    await userEvent.click(await screen.findByRole('radio', { name: 'Rosa' }));

    await userEvent.click(screen.getByRole('button', { name: es.product.moreUnits }));
    await userEvent.click(addToCart());

    expect(await screen.findByText(es.product.onlyLeft(1))).toBeInTheDocument();
  });

  it('given a new color, when picked, then the quantity starts again at 1', async () => {
    stubPage(NO_SHIPPING_RATES, productDetail({
      variants: [detailVariant('M', 'Rosa', 3), detailVariant('M', 'Celeste', 2)],
    }));
    renderRoute('/producto/luna');
    await userEvent.click(await screen.findByRole('radio', { name: 'Rosa' }));
    await userEvent.click(screen.getByRole('button', { name: es.product.moreUnits }));

    await userEvent.click(screen.getByRole('radio', { name: 'Celeste' }));

    expect(screen.getByRole('spinbutton', { name: es.product.quantity })).toHaveValue(1);
  });

  it('given a phone, when scrolled until the add button is off screen, then the fixed bar shows the price and adds as the main button', async () => {
    const intersect = stubIntersections();
    stubPage();
    const post = vi.spyOn(api, 'POST').mockResolvedValue(cart([cartItem()]));
    renderRoute('/producto/luna');
    await userEvent.click(await screen.findByRole('radio', { name: 'Rosa' }));
    expect(stickyBar()).toBeNull();

    intersect({ isIntersecting: false, top: -120 });

    const bar = stickyBar();
    expect(bar).not.toBeNull();
    const sticky = within(bar ?? document.body);
    expect(sticky.getByText(/^\$\s25\.000$/)).toBeInTheDocument();
    // The picker is off screen by then: the bar says what its button adds.
    expect(sticky.getByText(es.product.pickedSummary('Talle M', 'Rosa') ?? '')).toBeInTheDocument();
    await userEvent.click(sticky.getByRole('button', { name: es.product.addToCart }));
    expect(post).toHaveBeenCalledWith('/api/cart/items', { body: { variantId: 'M-Rosa', quantity: 1 } });
  });

  it('given no size picked, when the fixed bar shows, then its button says so, takes to the sizes and adds nothing (T-E7-120)', async () => {
    const intersect = stubIntersections();
    stubPage(NO_SHIPPING_RATES, productDetail({
      sizes: ['S', 'M'],
      variants: [detailVariant('S', 'Rosa', 3), detailVariant('M', 'Rosa', 3)],
      colors: ['Rosa'],
    }));
    const post = vi.spyOn(api, 'POST');
    renderRoute('/producto/luna');
    const sizes = await screen.findByRole('group', { name: es.product.size });
    intersect({ isIntersecting: false, top: -120 });

    await userEvent.click(within(stickyBar() ?? document.body).getByRole('button', { name: es.product.chooseSize }));

    expect(within(sizes).getAllByRole('radio')[0]).toHaveFocus();
    expect(post).not.toHaveBeenCalled();
  });

  it('given a product without stock, when the fixed bar shows, then it asks in WhatsApp for its return as the card does (T-E7-120, T-E7-137)', async () => {
    const intersect = stubIntersections();
    setStoreContact({ whatsAppNumber: '5493424000000' });
    stubPage(NO_SHIPPING_RATES, productDetail({ sizes: ['M'], colors: ['Rosa'], variants: [detailVariant('M', 'Rosa', 0)] }));
    renderRoute('/producto/luna');
    const ask = await screen.findByRole('link', { name: es.product.restockAskLabel });

    intersect({ isIntersecting: false, top: -120 });

    const bar = within(stickyBar() ?? document.body);
    expect(bar.getByRole('link', { name: es.product.restockAskLabel })).toHaveAttribute('href', ask.getAttribute('href'));
    expect(bar.queryByRole('button')).not.toBeInTheDocument();
  });

  it('given picks, when the fixed bar shows, then it names only the picked ones', () => {
    expect(es.product.pickedSummary('Talle M', 'Rosa')).toBe('Talle M · Rosa');
    expect(es.product.pickedSummary('Talle M', null)).toBe('Talle M');
    expect(es.product.pickedSummary(null, 'Rosa')).toBe('Rosa');
    expect(es.product.pickedSummary(null, null)).toBeNull();
  });

  it('given a picked color, when its swatch shows, then it carries the check badge for the eyes only', async () => {
    stubPage();
    renderRoute('/producto/luna');

    const colors = await screen.findByRole('group', { name: es.product.color });
    await userEvent.click(within(colors).getByRole('radio', { name: 'Rosa' }));

    const swatch = within(colors).getByRole('radio', { name: 'Rosa' }).closest('label');
    expect(swatch?.querySelector('.swatch-check')).toHaveAttribute('aria-hidden', 'true');
  });

  it('given the add button below the screen or back in view, when observed, then there is no fixed bar', async () => {
    const intersect = stubIntersections();
    stubPage();
    renderRoute('/producto/luna');
    await screen.findByRole('heading', { level: 1, name: 'Pijama Luna' });

    intersect({ isIntersecting: false, top: 900 });
    expect(stickyBar()).toBeNull();

    intersect({ isIntersecting: false, top: -120 });
    expect(stickyBar()).not.toBeNull();
    intersect({ isIntersecting: true, top: 200 });
    await waitFor(() => {
      expect(stickyBar()).toBeNull();
    });
  });

  it('given provinces with and without shipping, when each is chosen, then the cost, free shipping or where to ask for it shows', async () => {
    stubPage(answer(200, {
      zones: [{ province: 'SANTA_FE', costCents: 0 }, { province: 'CORDOBA', costCents: 650_000 }],
      freeShippingThresholdCents: null,
    }));
    renderRoute('/producto/luna');
    const province = await screen.findByRole('combobox', { name: es.product.shipping });

    await userEvent.selectOptions(province, 'CORDOBA');
    expect(screen.getByText(es.product.shippingTo('Córdoba', shown(650_000)))).toBeInTheDocument();

    await userEvent.selectOptions(province, 'SANTA_FE');
    expect(screen.getByText(es.product.freeShippingTo('Santa Fe'))).toBeInTheDocument();

    await userEvent.selectOptions(province, 'JUJUY');
    expect(screen.getByText(`${es.product.noShippingCost}.`)).toBeInTheDocument();
  });

  it('given the shipping costs fail to load, when a province is chosen, then a kind message sends to WhatsApp, not an error (T-E7-135)', async () => {
    stubPage(answer(500));
    setStoreContact({ whatsAppNumber: '5493425550000' });

    renderRoute('/producto/luna');

    await userEvent.selectOptions(await screen.findByRole('combobox', { name: es.product.shipping }), 'JUJUY');
    const ask = await screen.findByRole('link', { name: es.product.askShippingCost });
    expect(ask).toHaveAttribute('href', expect.stringContaining('5493425550000'));
    expect(ask.closest('[aria-live]')).toHaveTextContent(`${es.product.noShippingCost}, ${es.product.askShippingCost}.`);
  });

  it('given a very long description, when the product opens, then it is cut until "Ver más", and a short one is not (T-E7-121)', async () => {
    const long = 'Remera y short de algodón. '.repeat(20).trim();
    stubPage(undefined, productDetail({ description: long }));
    renderRoute('/producto/luna');

    const more = await screen.findByRole('button', { name: es.product.seeMore, expanded: false });
    expect(screen.getByText(long)).toHaveClass('cut');
    await userEvent.click(more);

    expect(screen.getByRole('button', { name: es.product.seeLess, expanded: true })).toHaveFocus();
    expect(screen.getByText(long)).not.toHaveClass('cut');
  });

  it('given an imported product without a material, when its description shows, then only the season is listed (T-E7-115)', async () => {
    stubPage(undefined, productDetail({ material: 'Sin especificar' }));
    renderRoute('/producto/luna');

    expect(await screen.findByText(es.product.season)).toBeInTheDocument();
    expect(screen.queryByText(es.product.material)).not.toBeInTheDocument();
  });

  it('given a phone, a computer and a long description, when the product opens, then its description starts open only on the computer and if it is short (T-E7-137)', async () => {
    const description = async () => (await screen.findByText(es.product.description, { selector: 'summary' })).closest('details');
    stubPage();
    const phone = renderRoute('/producto/luna');
    expect(await description()).not.toHaveAttribute('open');
    phone.unmount();

    stubComputer();
    const computer = renderRoute('/producto/luna');
    expect(await description()).toHaveAttribute('open');
    computer.unmount();

    stubPage(undefined, productDetail({ description: 'Remera y short de algodón. '.repeat(20) }));
    renderRoute('/producto/luna');
    expect(await description()).not.toHaveAttribute('open');
  });

  it('given a computer and a product, when its sections show, then the description is open with the material and the season on two rows, and the deliveries and the returns open with texts the store already had (T-E7-97, T-E7-121)', async () => {
    stubComputer();
    stubPage();
    renderRoute('/producto/luna');

    expect(await screen.findByText('Algodón')).toBeVisible();
    expect(screen.getByText(es.filters.seasons.WINTER)).toBeVisible();
    expect(/\.pdp-facts \{[^}]*grid-template-columns: max-content minmax\(0, 1fr\);/.test(productDetailCss)).toBe(true);

    expect(screen.getByText(es.faq.delivery.answer)).not.toBeVisible();
    await userEvent.click(screen.getByText(es.product.deliveries));
    expect(screen.getByText(es.faq.delivery.answer)).toBeVisible();
    await userEvent.click(screen.getByText(es.product.returns, { selector: 'summary' }));
    expect(screen.getByRole('link', { name: es.product.returnsLink })).toHaveAttribute('href', '/cambios-y-devoluciones');
    // The trust icons' link keeps the FAQ: two links, two places.
    expect(within(screen.getByRole('region', { name: es.faq.summary.label })).getByRole('link', { name: es.faq.summary.link }))
      .toHaveAttribute('href', '/preguntas-frecuentes');
  });
});

describe('"Completá tu look" on the product page (E7, D-08)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** The first page of the category, newest first, with the open product third. */
  const category = (others: number) => {
    const items = Array.from({ length: others }, (_, index) => product(`otro-${String(index)}`));
    items.splice(2, 0, product('luna'));
    return listed(items);
  };

  it('given a category with 6 other products, when a product page opens, then it shows the 4 newest without the open product', async () => {
    const get = stubPage(NO_SHIPPING_RATES, productDetail(), category(6));

    renderRoute('/producto/luna');

    const related = within(await screen.findByRole('region', { name: es.product.related }));
    expect(related.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/producto/otro-0',
      '/producto/otro-1',
      '/producto/otro-2',
      '/producto/otro-3',
    ]);
    expect(queriesTo(get, LISTING_PATH)).toEqual([{ category: 'pijamas-largos', page: 0 }]);
  });

  it('given related products, when a product page opens, then the store\'s flourish, decorative, sits right above "Completá tu look", whose title carries the filigree (T-E7-99)', async () => {
    stubPage(NO_SHIPPING_RATES, productDetail(), category(2));

    renderRoute('/producto/luna');

    const related = await screen.findByRole('region', { name: es.product.related });
    const flourish = related.querySelector('img.related-flourish');
    expect(flourish).toHaveAttribute('alt', '');
    expect(flourish?.nextElementSibling).toBe(within(related).getByRole('heading', { name: es.product.related }));
    expect(catalogCss).toMatch(
      /\.section-title::after,\s*\.related-title::after \{[^}]*width: 160px;[^}]*background: url\('[^']*filigree\.svg'\)/,
    );
  });

  it('given related products, when a product page opens, then "Completá tu look" sits below the info column (UC-03)', async () => {
    stubPage(NO_SHIPPING_RATES, productDetail(), category(2));

    renderRoute('/producto/luna');

    const related = await screen.findByRole('region', { name: es.product.related });
    const info = screen.getByRole('heading', { level: 1, name: 'Pijama Luna' }).parentElement;
    expect(info?.contains(related)).toBe(false);
    expect(info?.compareDocumentPosition(related)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('given a product page, when it opens, then the purchase card holds the picks, the buttons, the shipping by province and the sections, in that order (T-E7-119, T-E7-135)', async () => {
    stubPage(answer(200, { zones: [{ province: 'SANTA_FE', costCents: 0 }], freeShippingThresholdCents: null }));

    const { container } = renderRoute('/producto/luna');

    const province = await screen.findByRole('combobox', { name: es.product.shipping });
    const card = container.querySelector<HTMLElement>('.pdp-card.ornate-card');
    const sheet = within(card ?? document.body);
    expect(card?.querySelectorAll('.ornate-corner')).toHaveLength(4);
    expect(sheet.getByRole('heading', { level: 1, name: 'Pijama Luna' })).toBeInTheDocument();
    expect(sheet.getByText('Talle M')).toBeInTheDocument();
    const add = sheet.getByRole('button', { name: es.product.addToCart });
    const description = sheet.getByText(es.product.description, { selector: 'summary' });
    expect(card?.contains(province)).toBe(true);
    expect(add.compareDocumentPosition(province)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(province.compareDocumentPosition(description)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    // Always in sight: in no folding section. A plain cream box, without the stitches or the filigree.
    expect(province.closest('details')).toBeNull();
    expect(productDetailCss).toMatch(/\.shipping-estimator \{[^}]*border: 1px solid var\(--line\);[^}]*background: var\(--bg\);/);
    expect(productDetailCss).not.toMatch(/\.shipping-estimator(::before| label::after)/);
    expect(productDetailCss).toMatch(/\.shipping-estimator select \{[^}]*min-height: 48px;[^}]*border-radius: var\(--radius-pill\);/);
    // No floral divider beside the photos.
    expect(container.querySelector('.floral-divider')).toBeNull();
    // "Compartir" in the title row.
    const title = screen.getByRole('heading', { level: 1 });
    expect(title.closest('.pdp-title-row')?.querySelector('button')).toHaveAccessibleName(es.product.share);
  });

  it('given a product page, when it opens, then the trust strip goes with the photos, and on a phone the card shows between them (T-E7-135)', async () => {
    stubPage(NO_SHIPPING_RATES);

    const { container } = renderRoute('/producto/luna');

    const strip = await screen.findByRole('region', { name: es.faq.summary.label });
    expect(strip.previousElementSibling).toHaveClass('pdp-gallery');
    expect(strip.parentElement).toBe(container.querySelector('.pdp-media'));
    expect(productDetailCss).toMatch(/grid-template-areas:\s*'photos'\s*'info'\s*'trust';/);
    expect(productDetailCss).toMatch(/grid-template-areas: 'media info';/);
    // It stays on screen only while it fits.
    expect(productDetailCss).toMatch(/\.pdp-media\[data-fits\] \{\s*position: sticky;/);
    // So does the card beside it (T-E7-137): the shorter of the two is the one that moves.
    expect(productDetailCss).toMatch(/\.pdp-info\[data-fits\] \{\s*position: sticky;/);
  });

  it('given a page still loading, when styled, then it fills the screen and the WhatsApp button keeps its place, so nothing moves (T-E7-135)', () => {
    vi.spyOn(api, 'GET').mockReturnValue(new Promise(() => undefined));

    const { container } = renderRoute('/producto/luna');

    expect(container.querySelector('.pdp-layout')).toHaveClass('pdp-loading');
    expect(productDetailCss).toMatch(/\.pdp-loading \{[^}]*min-height: 100vh;/);
    expect(productDetailCss).toMatch(/\.pdp-whatsapp\.waiting \{\s*visibility: hidden;/);
  });

  it('given two units, when picked, then the add button shows the price of both (T-E7-135)', async () => {
    stubPage(NO_SHIPPING_RATES);
    renderRoute('/producto/luna');
    await userEvent.click(await screen.findByRole('radio', { name: 'Rosa' }));
    const add = addToCart();
    const cents = Number(add.textContent.replace(/\D/g, '')) * 100;
    expect(cents).toBeGreaterThan(0);

    await userEvent.click(screen.getByRole('button', { name: es.product.moreUnits }));

    expect(add).toHaveTextContent(shown(cents * 2));
  });

  it('given the trust strip, when styled, then each icon goes beside its words, two by two where they fit, and what loads keeps its place (T-E7-135)', () => {
    expect(helpCss).toMatch(/\.trust-badge\.waiting \{\s*visibility: hidden;/);
    expect(helpCss).toMatch(/\.trust-badge \{[^}]*grid-template-columns: 36px minmax\(0, 1fr\);/);
    expect(helpCss).toMatch(/@media \(min-width: 1040px\) \{\s*\.trust-badges \{[^}]*repeat\(2, minmax\(0, 1fr\)\)/);
  });

  it('given a category with no other products, when a product page opens, then "Completá tu look" is not shown', async () => {
    const get = stubPage(NO_SHIPPING_RATES, productDetail(), category(0));

    renderRoute('/producto/luna');

    await screen.findByRole('heading', { level: 1, name: 'Pijama Luna' });
    await waitFor(() => {
      expect(queriesTo(get, LISTING_PATH)).toHaveLength(1);
    });
    expect(screen.queryByRole('heading', { name: es.product.related })).not.toBeInTheDocument();
  });

  it('given the category listing fails, when a product page opens, then the product shows without "Completá tu look"', async () => {
    stubPage(NO_SHIPPING_RATES, productDetail(), answer(500));

    renderRoute('/producto/luna');

    expect(await screen.findByRole('heading', { level: 1, name: 'Pijama Luna' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: es.product.related })).not.toBeInTheDocument();
  });
});
