import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api/client.ts';
import { es } from '../../i18n/es.ts';
import { cart, cartItem } from '../../test/cartApi.ts';
import {
  answer,
  detailOrNoReviews,
  listed,
  NO_CART,
  NO_SHIPPING_RATES,
  product,
  SHIPPING_RATES_PATH,
  withHeader,
} from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';
import { UNDO_MS } from './CartPanel.tsx';
import baseCss from '../../styles/base.css?raw';

/** The product page of the pink M pijama (3 in stock), with this cart in the header. */
function stubStore(currentCart: unknown = NO_CART) {
  return vi.spyOn(api, 'GET').mockImplementation(withHeader((path: string) =>
    Promise.resolve(path === '/api/cart' ? currentCart : detailOrNoReviews(path))));
}

function stubAdd(next: never) {
  return vi.spyOn(api, 'POST').mockResolvedValue(next);
}

async function addPinkM() {
  await userEvent.click(await screen.findByRole('radio', { name: 'Rosa' }));
  await userEvent.click(screen.getByRole('button', { name: es.product.addToCart }));
}

const panel = () => screen.getByRole('dialog', { name: es.cart.title });

function nth(elements: HTMLElement[], index: number): HTMLElement {
  const element = elements[index];
  if (element === undefined) {
    throw new Error(`No element at ${String(index)}`);
  }
  return element;
}

describe('cart side panel (UC-08)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(navigator, 'vibrate');
  });

  it('given a successful add, when it finishes, then the side panel opens by itself and the counter updates', async () => {
    stubStore();
    const post = stubAdd(cart([cartItem()]));
    const vibrate = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    renderRoute('/producto/luna');
    expect(await screen.findByRole('button', { name: es.cart.open(0) })).toBeInTheDocument();

    await addPinkM();

    expect(post).toHaveBeenCalledWith('/api/cart/items', { body: { variantId: 'M-Rosa', quantity: 1 } });
    const opened = within(await screen.findByRole('dialog', { name: es.cart.title }));
    expect(opened.getByRole('link', { name: 'Pijama Luna' })).toHaveAttribute('href', '/producto/luna');
    expect(opened.getByText(es.cart.variant('Rosa', 'Talle M'))).toBeInTheDocument();
    expect(opened.getByRole('group', { name: es.cart.quantityOf('Pijama Luna') })).toHaveTextContent('1');
    expect(opened.getByRole('img', { name: es.cart.photoAlt('Pijama Luna', 'Rosa') }))
      .toHaveAttribute('src', '/uploads/luna-rosa-400.webp');
    expect(opened.getByText(es.cart.total).nextElementSibling).toHaveTextContent(/^\$\s25\.000$/);
    expect(screen.getByRole('button', { name: es.cart.open(1), hidden: true })).toBeInTheDocument();
    expect(vibrate).toHaveBeenCalledWith(18);
    for (const alert of screen.getAllByRole('alert', { hidden: true })) {
      expect(alert).toBeEmptyDOMElement();
    }
  });

  it('given a product without colors, when it is in the cart, then its line and photo name no color (T-E1-34)', async () => {
    stubStore();
    const item = cartItem();
    stubAdd(cart([{ ...item, product: { ...item.product, size: 'Único', color: 'Único' } }]));
    renderRoute('/producto/luna');

    await addPinkM();

    const opened = within(await screen.findByRole('dialog', { name: es.cart.title }));
    expect(opened.getByText('Talle único')).toBeInTheDocument();
    expect(opened.getByRole('img', { name: 'Pijama Luna' })).toBeInTheDocument();
  });

  it('given a device without vibration support, when adding, then the rest of the feedback works the same', async () => {
    stubStore();
    stubAdd(cart([cartItem({ quantity: 2 })]));
    renderRoute('/producto/luna');

    await addPinkM();

    expect(await screen.findByRole('dialog', { name: es.cart.title })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: es.cart.open(2), hidden: true })).toBeInTheDocument();
  });

  it('given a variant with stock 3 and 2 units in the cart, when 2 more do not fit, then "Solo quedan 3" is shown', async () => {
    const get = stubStore();
    stubAdd(answer(409, { problem: 'INSUFFICIENT_STOCK', variantId: 'M-Rosa', available: 3 }));
    renderRoute('/producto/luna');

    await addPinkM();

    expect(await screen.findByText(es.product.onlyLeft(3))).toHaveAttribute('role', 'alert');
    expect(es.product.onlyLeft(3)).toBe('Solo quedan 3');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(get.mock.calls.filter((call) => call[0] === '/api/catalog/products/{slug}')).toHaveLength(2);
  });

  it('given a variant the shop no longer sells, when adding it, then the page says so and the panel stays closed', async () => {
    stubStore();
    stubAdd(answer(404, { title: 'Not found' }));
    renderRoute('/producto/luna');

    await addPinkM();

    expect(await screen.findByText(es.product.noLongerAvailable)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('given a failed request, when adding, then the page asks to try again', async () => {
    stubStore();
    vi.spyOn(api, 'POST').mockRejectedValue(new TypeError('Failed to fetch'));
    renderRoute('/producto/luna');

    await addPinkM();

    expect(await screen.findByText(es.product.addError)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('given a cart, when the header button is tapped, then the panel shows it and closing gives the focus back', async () => {
    stubStore(cart([cartItem({ quantity: 2 })], 500_000));
    renderRoute('/producto/luna');
    const button = await screen.findByRole('button', { name: es.cart.open(2) });

    await userEvent.click(button);

    const opened = within(panel());
    expect(opened.getByText(es.cart.subtotal).nextElementSibling).toHaveTextContent(/^\$\s50\.000$/);
    expect(opened.getByText(es.cart.discount).nextElementSibling).toHaveTextContent(/^−\$\s5\.000$/);
    expect(opened.getByText(es.cart.total).nextElementSibling).toHaveTextContent(/^\$\s45\.000$/);
    await userEvent.click(opened.getByRole('button', { name: es.cart.close }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('given an empty cart, when the panel opens, then the chibi sleeps with its pillow, it says so and offers to keep shopping (T-E7-48)', async () => {
    stubStore();
    renderRoute('/producto/luna');

    await userEvent.click(await screen.findByRole('button', { name: es.cart.open(0) }));

    const empty = within(panel()).getByText(es.cart.empty);
    // Loaded when the empty cart shows (T-E6-28); its box holds the place until then.
    await waitFor(() => {
      expect(empty.previousElementSibling).toHaveClass('chibi');
    });
    const chibi = empty.previousElementSibling;
    expect(chibi).toHaveAttribute('aria-hidden', 'true');
    expect(chibi).toHaveAttribute('data-mood', 'asleep');
    expect(chibi).toHaveAttribute('data-pose', 'cart');
    expect(chibi?.querySelector('.chibi-pillow')).not.toBeNull();
    // T-E7-59: the stitched button in rose, named by its text alone.
    const keepShopping = within(panel()).getByRole('button', { name: es.cart.keepShopping });
    expect(keepShopping).toHaveClass('btn-stitched');
    expect(keepShopping.querySelector('.btn-stitched-arrow')).toHaveAttribute('aria-hidden', 'true');
    await userEvent.click(keepShopping);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('given a cart still loading, when the panel opens, then the sleepy moon is before "Cargando carrito…" and only the text is read (T-E7-54)', async () => {
    vi.spyOn(api, 'GET').mockImplementation(withHeader((path: string) =>
      path === '/api/cart' ? new Promise<never>(() => undefined) : Promise.resolve(detailOrNoReviews(path))));
    renderRoute('/producto/luna');

    await userEvent.click(await screen.findByRole('button', { name: /^Carrito/ }));

    const status = within(await screen.findByRole('dialog', { name: es.cart.title })).getByText(es.cart.loading);
    expect(status).toHaveAttribute('role', 'status');
    expect(status).toHaveTextContent(new RegExp(`^${es.cart.loading}$`));
    expect(status.querySelector('.night-loader-moon')).toHaveAttribute('aria-hidden', 'true');
  });

  it('given an empty cart, when the panel opens, then its text carries the sleepy kaomoji outside what is read (T-E7-52)', async () => {
    stubStore();
    renderRoute('/producto/luna');

    await userEvent.click(await screen.findByRole('button', { name: es.cart.open(0) }));

    const empty = within(panel()).getByText(es.cart.empty);
    expect(empty).toHaveAttribute('data-kaomoji', es.kaomoji.emptyCart);
    expect(empty).toHaveTextContent(new RegExp(`^${es.cart.empty}$`));
  });

  it('given an empty cart, when the panel opens, then "Lo más nuevo" shows the 4 newest not sold out and opening one closes it (T-E7-34)', async () => {
    const newest = listed([
      product('a'),
      product('b', { soldOut: true }),
      product('c'),
      product('d'),
      product('e'),
      product('f'),
    ]);
    vi.spyOn(api, 'GET').mockImplementation(withHeader((path: string) =>
      Promise.resolve(path === '/api/cart' ? NO_CART : path === '/api/catalog/products' ? newest : detailOrNoReviews(path))));
    const { router } = renderRoute('/producto/luna');

    await userEvent.click(await screen.findByRole('button', { name: es.cart.open(0) }));

    const section = within(await within(panel()).findByRole('region', { name: es.catalog.newest }));
    expect(section.getAllByRole('link').map((link) => link.getAttribute('href')))
      .toEqual(['/producto/a', '/producto/c', '/producto/d', '/producto/e']);
    await userEvent.click(section.getByRole('link', { name: /Pijama c/i }));
    expect(router.state.location.pathname).toBe('/producto/c');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('given an item the catalog no longer has, when the panel opens, then it still shows its line', async () => {
    // The server sends null; the generated type cannot say so for a nested object.
    stubStore(cart([cartItem({ product: null as never, status: 'UNAVAILABLE', available: 0 })]));
    renderRoute('/producto/luna');

    await userEvent.click(await screen.findByRole('button', { name: es.cart.open(1) }));

    expect(within(panel()).getByText(es.cart.unknownProduct)).toBeInTheDocument();
    expect(within(panel()).getByText(es.cart.soldOut)).toBeInTheDocument();
    expect(within(panel()).getByRole('group', { name: es.cart.quantityOf(es.cart.unknownProduct) }))
      .toHaveTextContent('1');
  });
});

/** Opens the panel from the header; GET /api/cart answers these carts in order, and the last one repeats. */
async function openWith(...carts: unknown[]) {
  const queue = [...carts];
  const get = vi.spyOn(api, 'GET').mockImplementation(withHeader((path: string) => {
    if (path !== '/api/cart') {
      return Promise.resolve(detailOrNoReviews(path));
    }
    return Promise.resolve(queue.length > 1 ? queue.shift() : queue[0]);
  }));
  renderRoute('/producto/luna');
  await userEvent.click(await screen.findByRole('button', { name: /^Carrito/ }));
  // The panel is downloaded the first time it opens (CartPanelOnDemand).
  await screen.findByRole('dialog', { name: es.cart.title });
  return get;
}

const cartReads = (get: { mock: { calls: unknown[][] } }) => get.mock.calls.filter((call) => call[0] === '/api/cart');

describe('cart side panel changes (UC-09)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given an item in the cart, when its quantity is changed to 0, then it is removed', async () => {
    await openWith(cart([cartItem()]));
    const patch = vi.spyOn(api, 'PATCH').mockResolvedValue(cart([]));

    await userEvent.click(within(panel()).getByRole('button', { name: es.cart.decrease('Pijama Luna') }));

    expect(patch).toHaveBeenCalledWith('/api/cart/items/{id}', {
      params: { path: { id: 'item-1' } },
      body: { quantity: 0 },
    });
    expect(await within(panel()).findByText(es.cart.empty)).toBeInTheDocument();
    expect(within(panel()).getByRole('button', { name: es.cart.close })).toHaveFocus();
    expect(screen.getByRole('button', { name: es.cart.open(0), hidden: true })).toBeInTheDocument();
  });

  it('given an item, when "+" is tapped, then the panel and the counter show the cart of the answer', async () => {
    await openWith(cart([cartItem()]));
    const patch = vi.spyOn(api, 'PATCH').mockResolvedValue(cart([cartItem({ quantity: 2 })]));

    await userEvent.click(within(panel()).getByRole('button', { name: es.cart.increase('Pijama Luna') }));

    expect(patch).toHaveBeenCalledWith('/api/cart/items/{id}', {
      params: { path: { id: 'item-1' } },
      body: { quantity: 2 },
    });
    expect(await screen.findByRole('button', { name: es.cart.open(2), hidden: true })).toBeInTheDocument();
    expect(within(panel()).getByText(es.cart.total).nextElementSibling).toHaveTextContent(/^\$\s50\.000$/);
  });

  it('given an item at its available stock, when the panel opens, then "+" is disabled', async () => {
    await openWith(cart([cartItem({ quantity: 3, available: 3 })]));

    expect(within(panel()).getByRole('button', { name: es.cart.increase('Pijama Luna') })).toBeDisabled();
    expect(within(panel()).getByRole('button', { name: es.cart.decrease('Pijama Luna') })).toBeEnabled();
  });

  it('given stock sold elsewhere, when "+" gets a 409, then the item says how many are left and the cart reloads', async () => {
    const get = await openWith(cart([cartItem({ quantity: 2 })]), cart([cartItem({ quantity: 2, available: 2 })]));
    vi.spyOn(api, 'PATCH').mockResolvedValue(
      answer(409, { problem: 'INSUFFICIENT_STOCK', variantId: 'M-Rosa', available: 2 }),
    );

    await userEvent.click(within(panel()).getByRole('button', { name: es.cart.increase('Pijama Luna') }));

    expect(await within(panel()).findByText(es.product.onlyLeft(2))).toHaveAttribute('role', 'alert');
    await vi.waitFor(() => {
      expect(cartReads(get)).toHaveLength(2);
    });
    await vi.waitFor(() => {
      expect(within(panel()).getByRole('button', { name: es.cart.increase('Pijama Luna') })).toBeDisabled();
    });
  });

  it('given an item removed in another tab, when it is changed, then the cart is read again', async () => {
    const get = await openWith(cart([cartItem()]), cart([]));
    vi.spyOn(api, 'PATCH').mockResolvedValue(answer(404, { title: 'Not found' }));

    await userEvent.click(within(panel()).getByRole('button', { name: es.cart.increase('Pijama Luna') }));

    expect(await within(panel()).findByText(es.cart.empty)).toBeInTheDocument();
    expect(cartReads(get)).toHaveLength(2);
  });

  it('given an item, when "Quitar" is tapped, then it is deleted', async () => {
    await openWith(cart([cartItem(), cartItem({ id: 'item-2', variantId: 'L-Rosa' })]));
    const remove = vi.spyOn(api, 'DELETE').mockResolvedValue(cart([cartItem()]));

    const buttons = within(panel()).getAllByRole('button', { name: es.cart.removeLabel('Pijama Luna') });
    await userEvent.click(nth(buttons, 1));

    expect(remove).toHaveBeenCalledWith('/api/cart/items/{id}', { params: { path: { id: 'item-2' } } });
    await vi.waitFor(() => {
      expect(within(panel()).getAllByRole('listitem')).toHaveLength(1);
    });
  });

  describe('undo a removal (T-E7-93)', () => {
    const notice = () => within(panel()).queryByText(es.cart.removedNotice('Pijama Luna'));
    const undo = () => within(panel()).getByRole('button', { name: es.cart.undoRemoveLabel('Pijama Luna') });

    async function removeTwoUnits() {
      await openWith(cart([cartItem({ quantity: 2 })]));
      vi.spyOn(api, 'DELETE').mockResolvedValue(cart([]));
      await userEvent.click(within(panel()).getByRole('button', { name: es.cart.removeLabel('Pijama Luna') }));
      expect(await within(panel()).findByText(es.cart.removedNotice('Pijama Luna'))).toBeInTheDocument();
    }

    it('given an item of 2 units, when "Quitar" removes it and "Deshacer" is pressed, then the same variant comes back with 2 units and the notice goes', async () => {
      await removeTwoUnits();
      const post = vi.spyOn(api, 'POST').mockResolvedValue(cart([cartItem({ quantity: 2 })]));

      expect(undo()).toHaveTextContent(es.cart.undoRemove);
      await userEvent.click(undo());

      expect(post).toHaveBeenCalledWith('/api/cart/items', { body: { variantId: 'M-Rosa', quantity: 2 } });
      expect(await within(panel()).findByRole('link', { name: 'Pijama Luna' })).toBeInTheDocument();
      await waitFor(() => {
        expect(notice()).not.toBeInTheDocument();
      });
      // Put back, not added: no "Agregado al carrito".
      expect(within(panel()).queryByText(es.cart.addedNotice)).not.toBeInTheDocument();
    });

    it('given an add from the product page, when the item is removed and put back within 4 s, then "Agregado al carrito" does not come back', async () => {
      stubStore();
      stubAdd(cart([cartItem()]));
      renderRoute('/producto/luna');
      await addPinkM();
      expect(await within(await screen.findByRole('dialog', { name: es.cart.title })).findByText(es.cart.addedNotice))
        .toBeInTheDocument();
      vi.spyOn(api, 'DELETE').mockResolvedValue(cart([]));

      await userEvent.click(within(panel()).getByRole('button', { name: es.cart.removeLabel('Pijama Luna') }));
      expect(await within(panel()).findByText(es.cart.removedNotice('Pijama Luna'))).toBeInTheDocument();
      await userEvent.click(undo());

      expect(await within(panel()).findByRole('link', { name: 'Pijama Luna' })).toBeInTheDocument();
      await waitFor(() => {
        expect(notice()).not.toBeInTheDocument();
      });
      expect(within(panel()).queryByText(es.cart.addedNotice)).not.toBeInTheDocument();
    });

    it('given "−" at 1, when it removes the item, then the notice offers it back too', async () => {
      await openWith(cart([cartItem({ quantity: 1 })]));
      vi.spyOn(api, 'PATCH').mockResolvedValue(cart([]));

      await userEvent.click(within(panel()).getByRole('button', { name: es.cart.decrease('Pijama Luna') }));

      expect(await within(panel()).findByText(es.cart.removedNotice('Pijama Luna'))).toBeInTheDocument();
      expect(undo()).toBeInTheDocument();
    });

    it('given the removal notice, when 8 seconds pass, then it goes; while the pointer rests on it, then it stays', async () => {
      await removeTwoUnits();
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const toast = notice()?.closest<HTMLElement>('.toast-removal');

      fireEvent.pointerEnter(toast as HTMLElement);
      act(() => {
        vi.advanceTimersByTime(UNDO_MS + 1000);
      });
      expect(notice()).toBeInTheDocument();
      fireEvent.pointerLeave(toast as HTMLElement);
      act(() => {
        vi.advanceTimersByTime(UNDO_MS);
      });

      await waitFor(() => {
        expect(notice()).not.toBeInTheDocument();
      });
      vi.useRealTimers();
    });

    it('given the stock gone, when "Deshacer" is pressed, then the notice says it could not put it back', async () => {
      await removeTwoUnits();
      vi.spyOn(api, 'POST').mockResolvedValue(answer(409, { problem: 'INSUFFICIENT_STOCK', variantId: 'M-Rosa', available: 0 }));

      await userEvent.click(undo());

      expect(await within(panel()).findByText(es.cart.undoNoStock)).toBeInTheDocument();
      expect(within(panel()).queryByRole('button', { name: es.cart.undoRemoveLabel('Pijama Luna') })).not.toBeInTheDocument();
    });

    it('given the removal notice, when the panel closes, then it goes with it', async () => {
      await removeTwoUnits();

      await userEvent.click(within(panel()).getByRole('button', { name: es.cart.close }));
      await waitFor(() => {
        expect(screen.queryByRole('dialog', { name: es.cart.title })).not.toBeInTheDocument();
      });
      await userEvent.click(screen.getByRole('button', { name: /^Carrito/ }));

      expect(await screen.findByRole('dialog', { name: es.cart.title })).toBeInTheDocument();
      expect(notice()).not.toBeInTheDocument();
    });
  });

  it('given a failed request, when an item is changed, then the panel asks to try again', async () => {
    await openWith(cart([cartItem()]));
    vi.spyOn(api, 'PATCH').mockRejectedValue(new TypeError('Failed to fetch'));

    await userEvent.click(within(panel()).getByRole('button', { name: es.cart.increase('Pijama Luna') }));

    expect(await within(panel()).findByText(es.cart.changeError)).toHaveAttribute('role', 'alert');
  });

  it('given an item at its stock, when the cart shows, then "+" is off and says why; with stock left it says nothing (T-E7-133)', async () => {
    await openWith(cart([cartItem({ quantity: 3, available: 3 }), cartItem({ id: 'item-2', quantity: 1, available: 5 })]));
    const [full, free] = within(panel()).getAllByRole('listitem').map((item) => within(item));

    expect(full?.getByRole('button', { name: es.cart.increase('Pijama Luna') })).toBeDisabled();
    expect(full?.getByText(es.cart.maxReached(3))).toHaveAttribute('aria-live', 'polite');
    expect(free?.queryByText(es.cart.maxReached(5))).not.toBeInTheDocument();
  });

  it('given items of 1 and of 2 units, when the cart shows, then only the second says the price of each and the title counts 3 (T-E7-133)', async () => {
    await openWith(cart([cartItem({ quantity: 2, available: 5 }), cartItem({ id: 'item-2', quantity: 1, available: 5 })]));
    const [two, one] = within(panel()).getAllByRole('listitem').map((item) => within(item));

    expect(two?.getByText(/^\$\s25\.000 c\/u$/)).toBeInTheDocument();
    expect(one?.queryByText(/c\/u$/)).not.toBeInTheDocument();
    expect(within(panel()).getByRole('heading', { level: 2, name: `${es.cart.title} (3)` })).toBeInTheDocument();
  });

  it('given a cart, when its summary shows, then the shipping waits for the checkout and nothing is said of installments or guarantees (T-E7-133, D-01)', async () => {
    await openWith(cart([cartItem()]));

    expect(within(panel()).getByText(es.cart.shipping).nextElementSibling).toHaveTextContent(es.cart.shippingLater);
    expect(within(panel()).getByText(es.cart.securePayment)).toBeInTheDocument();
    expect(panel()).not.toHaveTextContent(/cuotas|100%|env[ií]o gratis/i);
  });

  it('given an item at 1 with stock 5, when "+" is pressed twice before the server answers, then 2 and 3 show at once, the totals wait faded and the server gets 2 then 3 in order (T-E7-90)', async () => {
    await openWith(cart([cartItem({ quantity: 1, available: 5 })]));
    const answers: ((value: unknown) => void)[] = [];
    const patch = vi.spyOn(api, 'PATCH').mockImplementation(
      () => new Promise((resolve) => answers.push(resolve)) as never,
    );
    const item = () => nth(within(panel()).getAllByRole('listitem'), 0);
    const increase = () => within(panel()).getByRole('button', { name: es.cart.increase('Pijama Luna') });
    const totals = () => within(panel()).getByText(es.cart.total).closest('dl');

    await userEvent.click(increase());
    expect(within(item()).getByRole('group', { name: es.cart.quantityOf('Pijama Luna') })).toHaveTextContent('2');
    expect(within(item()).getByText(/^\$\s50\.000$/)).toBeInTheDocument();
    await userEvent.click(increase());
    expect(within(item()).getByRole('group', { name: es.cart.quantityOf('Pijama Luna') })).toHaveTextContent('3');
    expect(within(item()).getByText(/^\$\s75\.000$/)).toBeInTheDocument();
    // The totals are still the server's, faded, and the purchase waits.
    expect(totals()).toHaveAttribute('aria-busy', 'true');
    expect(within(panel()).getByText(es.cart.total).nextElementSibling).toHaveTextContent(/^\$\s25\.000$/);
    expect(within(panel()).getByRole('button', { name: es.cart.startCheckout })).toBeDisabled();

    // One after the other: the second waits for the first answer.
    await vi.waitFor(() => {
      expect(patch).toHaveBeenCalledTimes(1);
    });
    expect(patch).toHaveBeenLastCalledWith('/api/cart/items/{id}', { params: { path: { id: 'item-1' } }, body: { quantity: 2 } });
    act(() => {
      answers[0]?.(cart([cartItem({ quantity: 2, available: 5 })]));
    });
    await vi.waitFor(() => {
      expect(patch).toHaveBeenCalledTimes(2);
    });
    expect(patch).toHaveBeenLastCalledWith('/api/cart/items/{id}', { params: { path: { id: 'item-1' } }, body: { quantity: 3 } });
    // Still on its way: 3 stays shown, not the first answer's 2.
    expect(within(item()).getByRole('group', { name: es.cart.quantityOf('Pijama Luna') })).toHaveTextContent('3');
    act(() => {
      answers[1]?.(cart([cartItem({ quantity: 3, available: 5 })]));
    });

    await vi.waitFor(() => {
      expect(totals()).toHaveAttribute('aria-busy', 'false');
    });
    expect(within(panel()).getByText(es.cart.total).nextElementSibling).toHaveTextContent(/^\$\s75\.000$/);
    expect(within(panel()).getByRole('button', { name: es.cart.startCheckout })).toBeEnabled();
  });

  it('given an item at 2, when "+" is pressed and the server answers 409 with 2 available, then 2 comes back with "Solo quedan 2" (T-E7-90)', async () => {
    await openWith(cart([cartItem({ quantity: 2, available: 5 })]), cart([cartItem({ quantity: 2, available: 2 })]));
    let answer409: (value: unknown) => void = () => undefined;
    vi.spyOn(api, 'PATCH').mockImplementation(() => new Promise((resolve) => (answer409 = resolve)) as never);
    const quantity = () => within(panel()).getByRole('group', { name: es.cart.quantityOf('Pijama Luna') });

    await userEvent.click(within(panel()).getByRole('button', { name: es.cart.increase('Pijama Luna') }));
    expect(quantity()).toHaveTextContent('3');
    act(() => {
      answer409(answer(409, { problem: 'INSUFFICIENT_STOCK', variantId: 'M-Rosa', available: 2 }));
    });

    expect(await within(panel()).findByText(es.product.onlyLeft(2))).toBeInTheDocument();
    expect(quantity()).toHaveTextContent('2');
  });

  it('given a variant that sold out while in the cart, when the cart opens, then it is shown as unavailable', async () => {
    await openWith(cart([cartItem({ quantity: 2, status: 'UNAVAILABLE', available: 0 }), cartItem({ id: 'item-2' })]));

    const soldOut = nth(within(panel()).getAllByRole('listitem'), 0);
    expect(soldOut).toHaveClass('unavailable');
    expect(within(soldOut).getByText(es.cart.soldOut)).toBeInTheDocument();
    expect(within(soldOut).queryByText(/\$/)).not.toBeInTheDocument();
    expect(within(soldOut).getByRole('button', { name: es.cart.increase('Pijama Luna') })).toBeDisabled();
    expect(within(soldOut).getByRole('button', { name: es.cart.decrease('Pijama Luna') })).toBeEnabled();
    expect(within(panel()).getByText(es.cart.total).nextElementSibling).toHaveTextContent(/^\$\s25\.000$/);
  });

  it('given fewer units left than in the cart, when the cart opens, then the item asks to lower the quantity', async () => {
    await openWith(cart([cartItem({ quantity: 3, status: 'INSUFFICIENT_STOCK', available: 1 })]));

    expect(within(panel()).getByText(`${es.product.onlyLeft(1)}. ${es.cart.lowerToBuy}`)).toBeInTheDocument();
    expect(within(panel()).getByRole('button', { name: es.cart.increase('Pijama Luna') })).toBeDisabled();
  });

  it('given a price change in the catalog, when the cart opens, then the total uses the new price and it is announced', async () => {
    await openWith(cart([cartItem({ unitPriceCents: 3_000_000, previousUnitPriceCents: 2_500_000 })]));
    const post = vi.spyOn(api, 'POST').mockResolvedValue(cart([cartItem({ unitPriceCents: 3_000_000 })]));

    expect(within(panel()).getByRole('deletion')).toHaveTextContent(/^\$\s25\.000$/);
    expect(within(panel()).getByText(es.cart.total).nextElementSibling).toHaveTextContent(/^\$\s30\.000$/);
    expect(within(panel()).getByText(es.cart.pricesChanged)).toBeInTheDocument();

    await userEvent.click(within(panel()).getByRole('button', { name: es.cart.acknowledge }));

    expect(post).toHaveBeenCalledWith('/api/cart/acknowledge-prices');
    await vi.waitFor(() => {
      expect(within(panel()).queryByText(es.cart.pricesChanged)).not.toBeInTheDocument();
    });
    expect(within(panel()).queryByRole('deletion')).not.toBeInTheDocument();
  });
});

describe('cart side panel coupon (UC-10)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** A $20,000 cart: one pijama at ARS 20,000. */
  const item = () => cartItem({ unitPriceCents: 2_000_000 });
  const pijama10 = { code: 'PIJAMA10', status: 'APPLICABLE', missingCents: 0 } as const;
  const codeField = () => within(panel()).getByRole('textbox', { name: es.cart.couponCode });
  const applyButton = () => within(panel()).getByRole('button', { name: es.cart.applyCoupon });

  async function applyCode(code: string) {
    await userEvent.type(codeField(), code);
    await userEvent.click(applyButton());
  }

  it('given no code typed, when the panel shows, then "Aplicar" is disabled as a white button with faded text and a light border (T-E7-88)', async () => {
    await openWith(cart([item()]));

    expect(applyButton()).toBeDisabled();
    expect(applyButton()).toHaveClass('btn', 'btn-secondary');
    // jsdom does not cascade the layered base.css, so the rule is checked as written.
    expect(baseCss).toMatch(
      /\.btn-secondary:disabled \{\s*background: var\(--surface\);\s*color: var\(--ink-soft\);\s*border-color: var\(--line\);\s*\}/,
    );
    // After .btn:disabled, so with the same specificity it wins.
    expect(baseCss.indexOf('.btn-secondary:disabled')).toBeGreaterThan(baseCss.indexOf('.btn:disabled'));
  });

  it('given a valid 10% coupon, when applied to a $20,000 cart, then the discount is $2,000', async () => {
    await openWith(cart([item()]));
    const post = vi.spyOn(api, 'POST').mockResolvedValue(cart([item()], 200_000, pijama10));

    await applyCode('pijama10');

    expect(post).toHaveBeenCalledWith('/api/cart/coupon', { body: { code: 'pijama10' } });
    const discount = await within(panel()).findByText(es.cart.discountWith('PIJAMA10'));
    expect(discount.nextElementSibling).toHaveTextContent(/^−\$\s2\.000$/);
    expect(within(panel()).getByText(es.cart.total).nextElementSibling).toHaveTextContent(/^\$\s18\.000$/);
    expect(within(panel()).getByText(es.cart.coupon('PIJAMA10'))).toBeInTheDocument();
    expect(codeField()).toHaveValue('');
  });

  it('given a blank field, when the panel opens, then "Aplicar" is disabled', async () => {
    await openWith(cart([item()]));

    expect(applyButton()).toBeDisabled();
    await userEvent.type(codeField(), '   ');
    expect(applyButton()).toBeDisabled();
  });

  it('given an expired coupon, when applied, then "El cupón venció" is shown until the code is edited', async () => {
    await openWith(cart([item()]));
    vi.spyOn(api, 'POST').mockResolvedValue(answer(422, { problem: 'COUPON_EXPIRED' }));

    await applyCode('verano');

    expect(await within(panel()).findByText(es.cart.couponRefused.EXPIRED)).toHaveAttribute('role', 'alert');
    expect(es.cart.couponRefused.EXPIRED).toBe('El cupón venció.');
    expect(codeField()).toHaveValue('verano');
    expect(codeField()).toHaveAttribute('aria-invalid', 'true');

    await userEvent.type(codeField(), '2');

    expect(within(panel()).queryByText(es.cart.couponRefused.EXPIRED)).not.toBeInTheDocument();
  });

  it('given a cart below the minimum, when applied, then the user is told how much is missing', async () => {
    await openWith(cart([item()]));
    vi.spyOn(api, 'POST').mockResolvedValue(answer(422, { problem: 'COUPON_BELOW_MINIMUM', missingCents: 300_000 }));

    await applyCode('grande');

    expect(await within(panel()).findByText(/^Te faltan \$\s3\.000 para usar este cupón\.$/)).toHaveAttribute(
      'role',
      'alert',
    );
  });

  it.each([
    ['COUPON_UNKNOWN', es.cart.couponRefused.UNKNOWN],
    ['COUPON_INACTIVE', es.cart.couponRefused.INACTIVE],
    ['COUPON_NOT_STARTED', es.cart.couponRefused.NOT_STARTED],
    ['COUPON_USED_UP', es.cart.couponRefused.USED_UP],
  ])('given a refused code (%s), when applied, then it is rejected saying why', async (problem, message) => {
    await openWith(cart([item()]));
    vi.spyOn(api, 'POST').mockResolvedValue(answer(422, { problem }));

    await applyCode('codigo');

    expect(await within(panel()).findByText(message)).toHaveAttribute('role', 'alert');
    expect(within(panel()).queryByText(es.cart.discount)).not.toBeInTheDocument();
  });

  it('given a coupon already applied, when another is applied, then it replaces it', async () => {
    await openWith(cart([item()], 200_000, pijama10));
    vi.spyOn(api, 'POST').mockResolvedValue(
      cart([item()], 500_000, { code: 'FIJO5000', status: 'APPLICABLE', missingCents: 0 }),
    );

    await applyCode('fijo5000');

    expect(await within(panel()).findByText(es.cart.coupon('FIJO5000'))).toBeInTheDocument();
    expect(within(panel()).queryByText(es.cart.coupon('PIJAMA10'))).not.toBeInTheDocument();
    expect(within(panel()).getByText(es.cart.total).nextElementSibling).toHaveTextContent(/^\$\s15\.000$/);
  });

  it('given an applied coupon that stopped qualifying, when the cart opens, then it says why and discounts nothing', async () => {
    await openWith(cart([item()], 0, { code: 'GRANDE', status: 'BELOW_MINIMUM', missingCents: 100_000 }));

    expect(within(panel()).getByText(es.cart.coupon('GRANDE'))).toBeInTheDocument();
    expect(within(panel()).getByText(/^Te faltan \$\s1\.000 para usar este cupón\.$/)).toBeInTheDocument();
    expect(within(panel()).queryByText(es.cart.discountWith('GRANDE'))).not.toBeInTheDocument();
    expect(within(panel()).getByText(es.cart.total).nextElementSibling).toHaveTextContent(/^\$\s20\.000$/);
  });

  it('given an automatic coupon that applies (UC-23), when the cart opens, then its code labels the discount', async () => {
    await openWith(cart([item()], 200_000, null, { code: 'VERANO10', automatic: true }));

    expect(within(panel()).getByText(es.cart.discountWith('VERANO10')).nextElementSibling).toHaveTextContent(
      /^−\$\s2\.000$/,
    );
    expect(within(panel()).queryByText(es.cart.coupon('VERANO10'))).not.toBeInTheDocument();
    expect(within(panel()).getByText(es.cart.total).nextElementSibling).toHaveTextContent(/^\$\s18\.000$/);
  });

  it('given an applicable code and an automatic coupon that takes more (UC-23), when the cart opens, then the code is not added', async () => {
    await openWith(cart([item()], 400_000, pijama10, { code: 'VERANO20', automatic: true }));

    expect(within(panel()).getByText(es.cart.coupon('PIJAMA10'))).toBeInTheDocument();
    expect(
      within(panel()).getByText('Tu cupón PIJAMA10 no se suma: ya tenés un descuento mejor.'),
    ).toBeInTheDocument();
    expect(within(panel()).getByText(es.cart.discountWith('VERANO20'))).toBeInTheDocument();
    expect(within(panel()).queryByText(es.cart.discountWith('PIJAMA10'))).not.toBeInTheDocument();
  });

  it('given an applied coupon, when "Quitar" is tapped, then it is removed', async () => {
    await openWith(cart([item()], 200_000, pijama10));
    const remove = vi.spyOn(api, 'DELETE').mockResolvedValue(cart([item()]));

    await userEvent.click(within(panel()).getByRole('button', { name: es.cart.removeCouponLabel('PIJAMA10') }));

    expect(remove).toHaveBeenCalledWith('/api/cart/coupon');
    await vi.waitFor(() => {
      expect(within(panel()).queryByText(es.cart.coupon('PIJAMA10'))).not.toBeInTheDocument();
    });
    expect(within(panel()).queryByText(es.cart.discountWith('PIJAMA10'))).not.toBeInTheDocument();
  });

  it('given a failed removal, when "Quitar" is tapped, then the panel asks to try again', async () => {
    await openWith(cart([item()], 200_000, pijama10));
    vi.spyOn(api, 'DELETE').mockResolvedValue(answer(500));

    await userEvent.click(within(panel()).getByRole('button', { name: es.cart.removeCouponLabel('PIJAMA10') }));

    expect(await within(panel()).findByText(es.cart.couponRemoveError)).toHaveAttribute('role', 'alert');
  });

  it('given a cart emptied in another tab, when a code is applied, then the cart is read again', async () => {
    const get = await openWith(cart([item()]), cart([]));
    vi.spyOn(api, 'POST').mockResolvedValue(answer(409, { problem: 'EMPTY_CART' }));

    await applyCode('pijama10');

    expect(await within(panel()).findByText(es.cart.empty)).toBeInTheDocument();
    expect(cartReads(get)).toHaveLength(2);
  });

  it('given too many attempts, when a code is applied, then it asks to wait a minute', async () => {
    await openWith(cart([item()]));
    vi.spyOn(api, 'POST').mockResolvedValue(answer(429));

    await applyCode('pijama10');

    expect(await within(panel()).findByText(es.cart.couponTooManyAttempts)).toHaveAttribute('role', 'alert');
  });

  it('given a failed request, when a code is applied, then the panel asks to try again', async () => {
    await openWith(cart([item()]));
    vi.spyOn(api, 'POST').mockResolvedValue(answer(500));

    await applyCode('pijama10');

    expect(await within(panel()).findByText(es.cart.couponApplyError)).toHaveAttribute('role', 'alert');
  });
});

describe('cart side panel free shipping and notice (UC-08, E7)', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  /** Opens the panel from the header with this cart and these shipping rates. */
  async function openWithRates(currentCart: unknown, rates: unknown) {
    vi.spyOn(api, 'GET').mockImplementation(withHeader((path: string) => {
      if (path === SHIPPING_RATES_PATH) {
        return Promise.resolve(rates);
      }
      return Promise.resolve(path === '/api/cart' ? currentCart : detailOrNoReviews(path));
    }));
    renderRoute('/producto/luna');
    await userEvent.click(await screen.findByRole('button', { name: /^Carrito/ }));
    await screen.findByRole('dialog', { name: es.cart.title });
  }

  const freeFrom50000 = answer(200, { zones: [], freeShippingThresholdCents: 5_000_000 });

  it('given a $50,000 threshold and a $24,999 subtotal after discount, when the panel opens, then it reads "Te faltan $25.001"', async () => {
    // $29,999 less a $5,000 discount.
    await openWithRates(cart([cartItem({ unitPriceCents: 2_999_900 })], 500_000), freeFrom50000);

    expect(await within(panel()).findByText(/^Te faltan \$\s25\.001 para envío gratis$/)).toBeInTheDocument();
  });

  it('given a subtotal after discount of $50,000 or more, when the panel opens, then it reads "¡Tenés envío gratis!"', async () => {
    await openWithRates(cart([cartItem({ quantity: 2 })]), freeFrom50000);

    expect(await within(panel()).findByText(es.cart.freeShippingReached)).toBeInTheDocument();
  });

  it('given no threshold, when the panel opens, then there is no bar', async () => {
    await openWithRates(cart([cartItem()]), NO_SHIPPING_RATES);

    expect(await within(panel()).findByText(es.cart.total)).toBeInTheDocument();
    expect(within(panel()).queryByText(es.cart.freeShippingReached)).not.toBeInTheDocument();
    expect(within(panel()).queryByText(/para envío gratis/)).not.toBeInTheDocument();
  });

  it('given a product added from the product page, when the API answers 200, then "Agregado al carrito" shows over the header, whose only close button is the panel\'s (T-E7-87)', async () => {
    stubStore();
    stubAdd(cart([cartItem()]));
    renderRoute('/producto/luna');

    await addPinkM();

    const notice = await within(await screen.findByRole('dialog', { name: es.cart.title }))
      .findByText(es.cart.addedNotice);
    const region = notice.closest<HTMLElement>('[role="status"]');
    expect(region).not.toBeNull();
    // Laid over the panel's header, out of the flow, so the items keep their place and the added one stays in sight.
    expect(region?.previousElementSibling).toHaveClass('cart-head');
    expect(getComputedStyle(region as HTMLElement).position).toBe('absolute');
    // T-E7-87: a single "×" in the header, the panel's.
    expect(within(region as HTMLElement).queryByRole('button')).not.toBeInTheDocument();
    expect(within(panel()).getAllByRole('button', { name: /cerrar/i })).toHaveLength(1);
    expect(within(panel()).getByRole('button', { name: es.cart.close })).toBeInTheDocument();
  });

  describe('swipe to close (T-E7-90)', () => {
    /** A touch drag on the panel, from x 100 to x 100 + dx (and dy down), as one primary finger. */
    function drag(dialog: HTMLElement, dx: number, dy = 0) {
      const touch = { pointerId: 7, pointerType: 'touch', isPrimary: true };
      fireEvent.pointerDown(dialog, { ...touch, clientX: 100, clientY: 300 });
      fireEvent.pointerMove(dialog, { ...touch, clientX: 100 + dx / 2, clientY: 300 + dy / 2 });
      fireEvent.pointerMove(dialog, { ...touch, clientX: 100 + dx, clientY: 300 + dy });
      fireEvent.pointerUp(dialog, { ...touch, clientX: 100 + dx, clientY: 300 + dy });
    }

    async function openPanel() {
      HTMLElement.prototype.setPointerCapture = vi.fn();
      await openWith(cart([cartItem()]));
      const dialog = panel();
      Object.defineProperty(dialog, 'offsetWidth', { configurable: true, value: 390 });
      return dialog;
    }

    it('given an open cart panel, when a finger drags it past a third of its width toward its edge, then it closes', async () => {
      const dialog = await openPanel();

      drag(dialog, 200);

      await waitFor(() => {
        expect(screen.queryByRole('dialog', { name: es.cart.title })).not.toBeInTheDocument();
      });
    });

    it('given an open cart panel, when a finger drags it a little, then it follows and springs back open', async () => {
      const dialog = await openPanel();
      const touch = { pointerId: 7, pointerType: 'touch', isPrimary: true };

      fireEvent.pointerDown(dialog, { ...touch, clientX: 100, clientY: 300 });
      fireEvent.pointerMove(dialog, { ...touch, clientX: 125, clientY: 301 });
      // It follows the finger with `translate`, apart from the slide's `transform`.
      expect(dialog.style.translate).toBe('25px 0');
      fireEvent.pointerUp(dialog, { ...touch, clientX: 125, clientY: 301 });

      expect(dialog.style.translate).toBe('');
      expect(screen.getByRole('dialog', { name: es.cart.title })).toBeInTheDocument();
    });

    it('given an open cart panel, when a finger drags it vertically or away from its edge, then it does not move', async () => {
      const dialog = await openPanel();

      drag(dialog, 15, 200);
      drag(dialog, -200);

      expect(dialog.style.translate).toBe('');
      expect(screen.getByRole('dialog', { name: es.cart.title })).toBeInTheDocument();
    });

    it('given an open cart panel, when a mouse drags it, then it does not move: the mouse has the close button', async () => {
      const dialog = await openPanel();
      const mouse = { pointerId: 1, pointerType: 'mouse', isPrimary: true };

      fireEvent.pointerDown(dialog, { ...mouse, clientX: 100, clientY: 300 });
      fireEvent.pointerMove(dialog, { ...mouse, clientX: 300, clientY: 300 });
      fireEvent.pointerUp(dialog, { ...mouse, clientX: 300, clientY: 300 });

      expect(screen.getByRole('dialog', { name: es.cart.title })).toBeInTheDocument();
    });

    it('given an open cart panel, when the browser sends a close request (Android back, Escape), then it closes', async () => {
      const dialog = await openPanel();

      fireEvent(dialog, new Event('cancel', { cancelable: true }));

      await waitFor(() => {
        expect(screen.queryByRole('dialog', { name: es.cart.title })).not.toBeInTheDocument();
      });
    });
  });

  it('given an open panel, when a press starts inside it and is released on the dimmed page, then it stays open; when it starts and ends on the dim, then it closes (T-E7-87)', async () => {
    await openWith(cart([cartItem()]));
    const dialog = panel();
    const inside = within(dialog).getByRole('button', { name: es.cart.close });

    // A press that starts on a control inside and slips out: the browser clicks the dialog, the common ancestor.
    fireEvent.pointerDown(inside);
    fireEvent.click(dialog);
    expect(screen.getByRole('dialog', { name: es.cart.title })).toBeInTheDocument();

    fireEvent.pointerDown(dialog);
    fireEvent.click(dialog);
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: es.cart.title })).not.toBeInTheDocument();
    });
  });

  it('given the "Agregado al carrito" notice, when 4 s pass, then it closes by itself', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    stubStore();
    stubAdd(cart([cartItem()]));
    renderRoute('/producto/luna');

    await addPinkM();
    // The panel opens once the add's minimum wait (PROGRESS_MIN_MS) is over.
    const opened = await screen.findByRole('dialog', { name: es.cart.title });
    expect(await within(opened).findByText(es.cart.addedNotice)).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(3900);
    });
    expect(within(panel()).getByText(es.cart.addedNotice)).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(within(panel()).queryByText(es.cart.addedNotice)).not.toBeInTheDocument();
  });

  it('given a rejected add, when the API answers 409, then no notice shows', async () => {
    stubStore(cart([cartItem({ quantity: 2 })]));
    stubAdd(answer(409, { problem: 'INSUFFICIENT_STOCK', variantId: 'M-Rosa', available: 3 }));
    renderRoute('/producto/luna');

    await addPinkM();

    expect(await screen.findByText(es.product.onlyLeft(3))).toBeInTheDocument();
    expect(screen.queryByText(es.cart.addedNotice)).not.toBeInTheDocument();
  });
});
