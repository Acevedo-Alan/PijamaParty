import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api/client.ts';
import { es } from '../../i18n/es.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import { cart, cartItem } from '../../test/cartApi.ts';
import { answer, NO_CART, withHeader } from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';
import { forgetAccount } from '../account/forgetAccount.ts';
import { goToPayment } from '../orders/redirect.ts';
import { keptTrackingToken } from './trackingTokenStore.ts';
import { chooseOption } from '../../test/storeSelect.ts';

vi.mock('../orders/redirect.ts', () => ({ goToPayment: vi.fn() }));

const TOKEN = 'b'.repeat(43);
const PAYMENT_URL = 'https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=1';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** The step-1 summary of the pink M pijama (ARS 25,000) to a province, with this shipping cost. */
function quote(province: string, shippingCents: number) {
  return answer(200, {
    province,
    subtotalCents: 2_500_000,
    discountCents: 0,
    shippingCents,
    totalCents: 2_500_000 + shippingCents,
  });
}

const SHIPPING: Record<string, unknown> = {
  SANTA_FE: quote('SANTA_FE', 450_000),
  CORDOBA: quote('CORDOBA', 800_000),
  JUJUY: answer(422, { problem: 'NO_SHIPPING', province: 'JUJUY' }),
};

const MODO_OFF = answer(200, { providers: ['MERCADOPAGO'] });
const MODO_ON = answer(200, { providers: ['MERCADOPAGO', 'MODO'] });

/** GET answers: this cart (the same for every read), the shipping costs above and these payment providers. */
function stubGets(currentCart: unknown = cart([cartItem()]), providers: unknown = MODO_OFF) {
  return vi.spyOn(api, 'GET').mockImplementation(withHeader((path: string, options?: { params?: { query?: { province?: string } } }) => {
    if (path === '/api/checkout/shipping-cost') {
      return Promise.resolve(SHIPPING[options?.params?.query?.province ?? '']);
    }
    if (path === '/api/checkout/payment-providers') {
      return Promise.resolve(providers);
    }
    return Promise.resolve(path === '/api/cart' ? currentCart : NO_CART);
  }));
}

function stubPost(...answers: unknown[]) {
  const queue = [...answers];
  return vi.spyOn(api, 'POST').mockImplementation((() =>
    Promise.resolve(queue.length > 1 ? queue.shift() : queue[0])) as never);
}

/** The placed order: a checkout to redirect to (MODO), the card form on the page (MercadoPago, T-E3-29), or neither. */
const placed = (paymentUrl: string | null, payOnSite = false) =>
  answer(201, {
    number: 1001,
    trackingToken: TOKEN,
    status: 'AWAITING_PAYMENT',
    totalCents: 2_950_000,
    reservationExpiresAt: '2026-10-13T17:30:00Z',
    paymentUrl,
    payOnSite,
  });

const field = (name: string) => screen.getByLabelText(name);
const next = () => screen.getByRole('button', { name: es.checkout.toPayment });

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** "¿Quisiste decir {email}?", with or without a space before the "?" that follows the button. */
const suggesting = (email: string) => new RegExp(`^${escaped(es.checkout.emailSuggestion)} ${escaped(email)} ?\\?$`);

async function fillShipping(overrides: Partial<Record<string, string>> = {}) {
  const values: Record<string, string> = {
    [es.checkout.fields.firstName]: 'Ana',
    [es.checkout.fields.lastName]: 'Pérez',
    [es.checkout.fields.email]: 'ana@example.com',
    [es.checkout.fields.phone]: '342 456 7890',
    [es.checkout.fields.nationalId]: '30123456',
    [es.checkout.fields.street]: 'San Martín',
    [es.checkout.fields.number]: '1234',
    [es.checkout.fields.city]: 'Santa Fe',
    [es.checkout.fields.postalCode]: '3000',
    ...overrides,
  };
  for (const [label, value] of Object.entries(values)) {
    if (value !== '') {
      await userEvent.type(field(label), value);
    }
  }
}

async function chooseProvince(province: keyof typeof es.provinces) {
  await chooseOption(field(es.checkout.fields.province), es.provinces[province]);
}

const summary = () => within(screen.getByRole('complementary', { name: es.checkout.summaryTitle }));
const totalOfSummary = () => summary().getByText(es.checkout.total).nextElementSibling;

/** Fills step 1 to Santa Fe, with these fields changed, and goes on to step 2. */
async function goToPaymentStep(shipping: Partial<Record<string, string>> = {}) {
  await screen.findByRole('heading', { name: es.checkout.shippingTitle });
  await fillShipping(shipping);
  await chooseProvince('SANTA_FE');
  await waitFor(() => {
    expect(totalOfSummary()).toHaveTextContent(/^\$\s29\.500$/);
  });
  await userEvent.click(next());
  await screen.findByRole('heading', { name: es.checkout.paymentTitle });
}

/** Fills step 1 to Santa Fe, then goes through step 2 to the review, choosing this provider. */
async function goToReview(providerName?: string) {
  await goToPaymentStep();
  if (providerName !== undefined) {
    await userEvent.click(await screen.findByRole('radio', { name: new RegExp(`^${escaped(providerName)}`) }));
  }
  await userEvent.click(screen.getByRole('button', { name: es.checkout.toReview }));
  await screen.findByRole('heading', { name: es.checkout.reviewTitle });
}

const providerOptions = () => screen.getAllByRole('radio').map((radio) => (radio as HTMLInputElement).value);

/** "Confirmar y pagar · {total}" (T-E7-38). */
const confirmButton = () => screen.getByRole('button', { name: new RegExp(`^${escaped(es.checkout.confirm)}`) });

async function acceptAndConfirm() {
  await userEvent.click(screen.getByRole('checkbox'));
  await userEvent.click(confirmButton());
}

// Typing a whole form takes a few seconds, more in a busy parallel run.
describe('checkout in 3 steps (UC-13, T-E3-11)', { timeout: 30_000 }, () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(goToPayment).mockClear();
  });

  it('given an empty required field, when trying to go on, then it does not go on and the missing field is shown', async () => {
    stubGets();
    renderRoute('/checkout');
    await screen.findByRole('heading', { name: es.checkout.shippingTitle });

    await fillShipping({ [es.checkout.fields.street]: '' });
    await chooseProvince('SANTA_FE');
    await userEvent.click(next());

    const street = field(es.checkout.fields.street);
    expect(street).toHaveAttribute('aria-invalid', 'true');
    expect(street).toHaveAccessibleDescription(es.checkout.errors.street);
    expect(street).toHaveFocus();
    expect(screen.queryByRole('heading', { name: es.checkout.paymentTitle })).not.toBeInTheDocument();
  });

  it('given an empty first name and a blank last name (D-13), when trying to go on, then each is marked', async () => {
    stubGets();
    renderRoute('/checkout');
    await screen.findByRole('heading', { name: es.checkout.shippingTitle });

    await fillShipping({ [es.checkout.fields.firstName]: '', [es.checkout.fields.lastName]: ' ' });
    await chooseProvince('SANTA_FE');
    await userEvent.click(next());

    const firstName = field(es.checkout.fields.firstName);
    expect(firstName).toHaveAccessibleDescription(es.checkout.errors.firstName);
    expect(firstName).toHaveFocus();
    expect(field(es.checkout.fields.lastName)).toHaveAccessibleDescription(es.checkout.errors.lastName);
    expect(screen.queryByRole('heading', { name: es.checkout.paymentTitle })).not.toBeInTheDocument();
  });

  it('given a national ID with an invalid format, when validated, then it is rejected', async () => {
    stubGets();
    renderRoute('/checkout');
    await screen.findByRole('heading', { name: es.checkout.shippingTitle });

    await fillShipping({ [es.checkout.fields.nationalId]: '12345' });
    await chooseProvince('SANTA_FE');
    await userEvent.click(next());

    expect(field(es.checkout.fields.nationalId)).toHaveAccessibleDescription(es.checkout.errors.nationalId);
    expect(screen.queryByRole('heading', { name: es.checkout.paymentTitle })).not.toBeInTheDocument();
  });

  it('given an email with a misspelled domain, when the field loses the focus, then a correction is suggested and can be applied', async () => {
    stubGets();
    renderRoute('/checkout');
    await screen.findByRole('heading', { name: es.checkout.shippingTitle });

    await userEvent.type(field(es.checkout.fields.email), 'ana@gmial.com');
    await userEvent.tab();

    const email = field(es.checkout.fields.email);
    expect(email).toHaveAccessibleDescription(suggesting('ana@gmail.com'));
    await userEvent.click(screen.getByRole('button', { name: 'ana@gmail.com' }));

    expect(email).toHaveValue('ana@gmail.com');
    expect(email).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'ana@gmail.com' })).not.toBeInTheDocument();
  });

  it('given an email with a misspelled domain, when the buyer goes on, then it stops once at the suggestion without blocking', async () => {
    stubGets();
    renderRoute('/checkout');
    await screen.findByRole('heading', { name: es.checkout.shippingTitle });

    await fillShipping({ [es.checkout.fields.email]: 'ana@hotmal.com' });
    await chooseProvince('SANTA_FE');
    await waitFor(() => {
      expect(totalOfSummary()).toHaveTextContent(/^\$\s29\.500$/);
    });
    await userEvent.click(next());

    const email = field(es.checkout.fields.email);
    expect(email).toHaveFocus();
    expect(email).toHaveAccessibleDescription(suggesting('ana@hotmail.com'));
    expect(email).toHaveAttribute('aria-invalid', 'false');
    expect(screen.queryByRole('heading', { name: es.checkout.paymentTitle })).not.toBeInTheDocument();

    await userEvent.click(next());

    expect(await screen.findByRole('heading', { name: es.checkout.paymentTitle })).toBeInTheDocument();
  });

  it('given an email with a common domain, when the buyer goes on, then nothing is suggested', async () => {
    stubGets();
    renderRoute('/checkout');
    await screen.findByRole('heading', { name: es.checkout.shippingTitle });

    await fillShipping({ [es.checkout.fields.email]: 'ana@gmail.com' });
    await chooseProvince('SANTA_FE');
    await waitFor(() => {
      expect(totalOfSummary()).toHaveTextContent(/^\$\s29\.500$/);
    });
    await userEvent.click(next());

    expect(await screen.findByRole('heading', { name: es.checkout.paymentTitle })).toBeInTheDocument();
  });

  it('given a cart with a variant out of stock, when the checkout opens, then it is announced and the cart must be fixed to go on', async () => {
    stubGets(cart([cartItem(), cartItem({ id: 'item-2', variantId: 'L-Rosa', status: 'UNAVAILABLE', available: 0 })]));
    renderRoute('/checkout');

    expect(await screen.findByText(es.checkout.cartNotReady)).toBeInTheDocument();
    expect(next()).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: es.checkout.reviewCart }));

    // The cart panel is downloaded the first time it opens.
    expect(await screen.findByRole('dialog', { name: es.cart.title })).toHaveAttribute('open');
  });

  it('given a province without a cost, when the buyer picks it, then it is told there is no shipping to that zone', async () => {
    stubGets();
    renderRoute('/checkout');
    await screen.findByRole('heading', { name: es.checkout.shippingTitle });

    await fillShipping();
    await chooseProvince('JUJUY');

    expect(await screen.findByText(es.checkout.noShipping)).toBeInTheDocument();
    await userEvent.click(next());
    expect(screen.queryByRole('heading', { name: es.checkout.paymentTitle })).not.toBeInTheDocument();
  });

  it('given a buyer who goes back a step, when the province changes, then the shipping cost and the total are recalculated', async () => {
    const get = stubGets();
    renderRoute('/checkout');
    await screen.findByRole('heading', { name: es.checkout.shippingTitle });
    expect(summary().getByText(es.checkout.shippingPending)).toBeInTheDocument();

    await fillShipping();
    await chooseProvince('SANTA_FE');
    await waitFor(() => {
      expect(totalOfSummary()).toHaveTextContent(/^\$\s29\.500$/);
    });
    await userEvent.click(next());
    await userEvent.click(await screen.findByRole('button', { name: es.checkout.back }));
    await chooseProvince('CORDOBA');

    await waitFor(() => {
      expect(totalOfSummary()).toHaveTextContent(/^\$\s33\.000$/);
    });
    expect(get).toHaveBeenCalledWith('/api/checkout/shipping-cost', expect.objectContaining({
      params: { query: { province: 'CORDOBA' } },
    }));
  });

  it('given a buyer who typed "alan" and "santa fe", when the review shows, then it reads "Alan" and "Santa Fe"', async () => {
    stubGets();
    renderRoute('/checkout');

    await goToPaymentStep({
      [es.checkout.fields.firstName]: 'alan',
      [es.checkout.fields.lastName]: 'pérez',
      [es.checkout.fields.city]: 'santa fe',
    });
    await userEvent.click(screen.getByRole('button', { name: es.checkout.toReview }));
    await screen.findByRole('heading', { name: es.checkout.reviewTitle });

    const main = within(screen.getByRole('main'));
    expect(main.getByText('Alan Pérez')).toBeInTheDocument();
    expect(main.getByText(es.checkout.place('Santa Fe', 'Santa Fe', '3000'))).toBeInTheDocument();
  });

  it('given a confirmed MercadoPago checkout, when the order is placed, then its page opens with the card form and the token is kept', async () => {
    stubGets();
    const post = stubPost(placed(null, true));
    const { router } = renderRoute('/checkout');
    await goToReview();

    await acceptAndConfirm();

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/pedido/${TOKEN}`);
    });
    expect(router.state.location.state).toEqual({ payOnSite: true });
    expect(goToPayment).not.toHaveBeenCalled();
    expect(post).toHaveBeenCalledWith('/api/checkout', {
      params: { header: { 'Idempotency-Key': expect.stringMatching(UUID) as unknown } },
      fetch: expect.any(Function) as unknown,
      body: {
        buyer: {
          firstName: 'Ana',
          lastName: 'Pérez',
          email: 'ana@example.com',
          phone: '342 456 7890',
          nationalId: '30123456',
        },
        address: { street: 'San Martín', number: '1234', city: 'Santa Fe', province: 'SANTA_FE', postalCode: '3000' },
        paymentProvider: 'MERCADOPAGO',
        acceptedTerms: true,
      },
    });
    expect(keptTrackingToken()).toBe(TOKEN);
  });

  it('given a provider that could not be reached, when the order is placed, then the tracking page opens', async () => {
    stubGets();
    stubPost(placed(null));
    const { router } = renderRoute('/checkout');
    await goToReview();

    await acceptAndConfirm();

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/pedido/${TOKEN}`);
    });
    expect(goToPayment).not.toHaveBeenCalled();
  });

  it('given MODO switched off, when the payment step opens, then only MercadoPago is offered, chosen', async () => {
    stubGets();
    renderRoute('/checkout');

    await goToPaymentStep();

    expect(providerOptions()).toEqual(['MERCADOPAGO']);
    expect(screen.getByRole('radio', { name: /^MercadoPago/ })).toBeChecked();
    expect(screen.getByText(es.checkout.providers.MERCADOPAGO.hint)).toBeInTheDocument();
  });

  it('given the payment providers could not be read, when the payment step opens, then MercadoPago is offered', async () => {
    stubGets(cart([cartItem()]), answer(500));
    renderRoute('/checkout');

    await goToPaymentStep();

    expect(providerOptions()).toEqual(['MERCADOPAGO']);
  });

  it('given MODO switched on, when the buyer chooses it and confirms, then the order is placed with MODO', async () => {
    stubGets(cart([cartItem()]), MODO_ON);
    const post = stubPost(placed('https://site.modo.com.ar/checkout?id=pr-1'));
    renderRoute('/checkout');

    await goToPaymentStep();
    await waitFor(() => {
      expect(providerOptions()).toEqual(['MERCADOPAGO', 'MODO']);
    });
    expect(screen.getByRole('radio', { name: /^MercadoPago/ })).toBeChecked();
    expect(screen.getByText(es.checkout.providers.MODO.hint)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: /^MODO/ }));
    await userEvent.click(screen.getByRole('button', { name: es.checkout.toReview }));
    await screen.findByRole('heading', { name: es.checkout.reviewTitle });
    expect(within(screen.getByRole('main')).getByText(es.checkout.providers.MODO.name)).toBeInTheDocument();

    await acceptAndConfirm();

    await waitFor(() => {
      expect(goToPayment).toHaveBeenCalledWith('https://site.modo.com.ar/checkout?id=pr-1');
    });
    expect(post).toHaveBeenCalledWith('/api/checkout', expect.objectContaining({
      body: expect.objectContaining({ paymentProvider: 'MODO' }) as unknown,
    }));
  });

  it('given MODO switched off after the page read it, when confirming with MODO, then the payment step asks for another method', async () => {
    const get = stubGets(cart([cartItem()]), MODO_ON);
    stubPost(answer(400, { problem: 'PAYMENT_PROVIDER_NOT_ENABLED', paymentProvider: 'MODO' }));
    renderRoute('/checkout');
    await goToReview(es.checkout.providers.MODO.name);
    get.mockImplementation(((path: string) =>
      Promise.resolve(path === '/api/checkout/payment-providers' ? MODO_OFF : cart([cartItem()]))) as never);

    await acceptAndConfirm();

    // The review also has a "Medio de pago" heading: wait for the answer before looking for the step's.
    expect(await screen.findByText(es.checkout.refused.paymentProviderNotEnabled)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: es.checkout.paymentTitle })).toHaveFocus();
    await waitFor(() => {
      expect(providerOptions()).toEqual(['MERCADOPAGO']);
    });
    expect(screen.getByRole('radio', { name: /^MercadoPago/ })).toBeChecked();
  });

  it('given the terms not accepted, when confirming, then nothing is sent and the checkbox says why', async () => {
    stubGets();
    const post = stubPost(placed(PAYMENT_URL));
    renderRoute('/checkout');
    await goToReview();

    await userEvent.click(confirmButton());

    expect(screen.getByRole('checkbox')).toHaveAccessibleDescription(es.checkout.termsRequired);
    expect(post).not.toHaveBeenCalled();
  });

  it('given buyer data the server refuses, when confirming, then step 1 shows the named fields', async () => {
    stubGets();
    stubPost(answer(422, { problem: 'INVALID_BUYER_DATA', fields: ['postalCode'] }));
    renderRoute('/checkout');
    await goToReview();

    await acceptAndConfirm();

    const postalCode = await screen.findByLabelText(es.checkout.fields.postalCode);
    expect(postalCode).toHaveAccessibleDescription(es.checkout.errors.postalCode);
    expect(screen.getByRole('heading', { name: es.checkout.shippingTitle })).toBeInTheDocument();
  });

  it('given an applicable code and an automatic coupon that takes more (UC-23), when the checkout opens, then the summary says the code is not added', async () => {
    stubGets(
      cart([cartItem()], 500_000, { code: 'PIJAMA10', status: 'APPLICABLE', missingCents: 0 }, {
        code: 'VERANO20',
        automatic: true,
      }),
    );
    renderRoute('/checkout');

    await screen.findByRole('heading', { name: es.checkout.shippingTitle });

    expect(summary().getByText(es.cart.coupon('PIJAMA10'))).toBeInTheDocument();
    expect(summary().getByText('Tu cupón PIJAMA10 no se suma: ya tenés un descuento mejor.')).toBeInTheDocument();
    expect(summary().getByText(es.checkout.discountWith('VERANO20')).nextElementSibling).toHaveTextContent(
      /^−\$\s5\.000$/,
    );
  });

  it('given a coupon that no longer applies, when confirming, then the buyer is told to remove it', async () => {
    stubGets();
    stubPost(answer(409, { problem: 'COUPON_NOT_APPLICABLE', couponStatus: 'EXPIRED' }));
    renderRoute('/checkout');
    await goToReview();

    await acceptAndConfirm();

    expect(await screen.findByText(es.checkout.refused.couponNotApplicable)).toBeInTheDocument();
  });

  it('given a confirmation, when it waits for the answer, then the pay button shows the progress bar with the chibi, and a refusal drains it', async () => {
    stubGets();
    stubPost(answer(409, { problem: 'CART_NOT_READY' }));
    renderRoute('/checkout');
    await goToReview();

    await acceptAndConfirm();

    const waiting = screen.getByRole('button', { name: es.checkout.confirming });
    expect(waiting).toHaveAttribute('data-state', 'loading');
    expect(waiting.querySelector('.btn-progress-bar')).toBeInTheDocument();
    expect(waiting.querySelector('.btn-progress-chibi')).toBeInTheDocument();
    expect(await screen.findByText(es.checkout.refused.cartNotReady)).toBeInTheDocument();
    expect(confirmButton()).toHaveAttribute('data-state', 'failed');
  });

  it('given a refused confirmation, when its reason shows, then it is an alert box with a warning icon', async () => {
    stubGets();
    stubPost(answer(409, { problem: 'CART_NOT_READY' }));
    renderRoute('/checkout');
    await goToReview();

    await acceptAndConfirm();

    const box = (await screen.findByText(es.checkout.refused.cartNotReady)).closest('.alert-box');
    expect(box?.closest('[role="alert"]')).not.toBeNull();
    expect(box?.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
  });

  it('given an unexpected answer the page cannot read, when confirming, then the buyer still sees a message', async () => {
    stubGets();
    stubPost(answer(418));
    renderRoute('/checkout');
    await goToReview();

    await acceptAndConfirm();

    expect(await screen.findByText(es.checkout.refused.unknown)).toBeInTheDocument();
    expect(confirmButton()).toHaveAttribute('data-state', 'failed');
  });

  it('given a confirmation without an answer, when retried, then the same Idempotency-Key is repeated', async () => {
    stubGets();
    const post = stubPost(answer(503), answer(409, { problem: 'CART_NOT_READY' }), placed(PAYMENT_URL));
    renderRoute('/checkout');
    await goToReview();

    await acceptAndConfirm();
    expect(await screen.findByText(es.checkout.refused.unknown)).toBeInTheDocument();
    await userEvent.click(confirmButton());
    expect(await screen.findByText(es.checkout.refused.cartNotReady)).toBeInTheDocument();
    await userEvent.click(confirmButton());

    await waitFor(() => {
      expect(post).toHaveBeenCalledTimes(3);
    });
    const keys = post.mock.calls.map(
      (call) => (call[1] as { params: { header: Record<string, string> } }).params.header['Idempotency-Key'],
    );
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[1]);
  });

  it('given the same key still being processed, when retried, then the same Idempotency-Key is repeated', async () => {
    stubGets();
    const post = stubPost(answer(409, { problem: 'IDEMPOTENCY_KEY_IN_USE' }), placed(PAYMENT_URL));
    renderRoute('/checkout');
    await goToReview();

    await acceptAndConfirm();
    expect(await screen.findByText(es.checkout.refused.unknown)).toBeInTheDocument();
    await userEvent.click(confirmButton());

    await waitFor(() => {
      expect(post).toHaveBeenCalledTimes(2);
    });
    const keys = post.mock.calls.map(
      (call) => (call[1] as { params: { header: Record<string, string> } }).params.header['Idempotency-Key'],
    );
    expect(keys[1]).toBe(keys[0]);
  });

  it('given an empty cart, when the checkout opens, then it says so with a way back to the store', async () => {
    stubGets(NO_CART);
    renderRoute('/checkout');

    // The closed cart panel says the same, so only the page is searched.
    const page = within(screen.getByRole('main'));
    expect(await page.findByText(es.checkout.empty)).toBeInTheDocument();
    expect(page.getByRole('link', { name: es.checkout.goShopping })).toHaveAttribute('href', '/');
  });

  it('given an empty cart, when the checkout opens, then the sleeping chibi shows over the texts, hidden from screen readers (T-E7-88)', async () => {
    stubGets(NO_CART);
    renderRoute('/checkout');

    const page = within(screen.getByRole('main'));
    const empty = (await page.findByText(es.checkout.empty)).closest('.checkout-empty');
    const chibi = empty?.querySelector('.checkout-empty-chibi');
    expect(chibi).toBeInTheDocument();
    expect(empty?.firstElementChild).toBe(chibi);
    await waitFor(() => {
      expect(empty?.querySelector('.checkout-empty-chibi[aria-hidden="true"]')).not.toBeNull();
    });
  });

  it('given a cart with items, when the cart panel starts the purchase, then the checkout opens', async () => {
    stubGets();
    const { router } = renderRoute('/buscar');

    await userEvent.click(await screen.findByRole('button', { name: es.cart.open(1) }));
    await userEvent.click(await screen.findByRole('button', { name: es.cart.startCheckout }));

    expect(router.state.location.pathname).toBe('/checkout');
  });

  it('given a cart without available items, when the cart panel opens, then the purchase cannot start', async () => {
    stubGets(cart([cartItem({ status: 'UNAVAILABLE', available: 0 })]));
    renderRoute('/buscar');

    await userEvent.click(await screen.findByRole('button', { name: es.cart.open(1) }));

    expect(await screen.findByRole('button', { name: es.cart.startCheckout })).toBeDisabled();
  });
});

describe('checkout layout and final action (T-E7-38)', { timeout: 30_000 }, () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given the review with MercadoPago, when it shows, then the button carries the total and the note says where the payment happens', async () => {
    stubGets();
    renderRoute('/checkout');

    await goToReview();

    expect(
      screen.getByRole('button', { name: es.checkout.confirmWithTotal(formatMoney(2_950_000)) }),
    ).toBeEnabled();
    expect(
      screen.getByText('Vas a ingresar los datos de tu tarjeta en el paso siguiente, sin salir de la tienda.'),
    ).toBeInTheDocument();
  });

  it('given the review with MODO, when it shows, then the note says the payment is completed at MODO (T-E7-46)', async () => {
    stubGets(cart([cartItem()]), MODO_ON);
    renderRoute('/checkout');

    await goToReview('MODO');

    expect(screen.getByText('Vas a completar el pago en MODO.')).toBeInTheDocument();
  });

  const reviewBlock = (title: string) => screen.getByRole('heading', { level: 3, name: title }).closest('section');

  it('given the review with a shipping of $4.500, when it shows, then contact and delivery are grouped and delivery names Correo Argentino with its cost (T-E7-45)', async () => {
    stubGets();
    renderRoute('/checkout');

    await goToReview();

    const block = reviewBlock(es.checkout.contactAndShipping);
    if (block === null) {
      throw new Error('No "Contacto y envío" block');
    }
    const groups = within(block).getAllByRole('heading', { level: 4 }).map((heading) => heading.closest('div'));
    expect(groups.map((group) => group?.querySelector('h4')?.textContent)).toEqual([
      es.checkout.contactGroup,
      es.checkout.deliveryGroup,
    ]);
    const [contact, delivery] = groups;
    if (contact == null || delivery == null) {
      throw new Error('Missing a review group');
    }
    expect(within(delivery).getByText(/^Correo Argentino a domicilio · \$\s4\.500$/)).toBeInTheDocument();
    expect(contact).not.toHaveTextContent(/Correo Argentino/);
  });

  it('given free shipping, when the review shows, then delivery reads "Correo Argentino a domicilio · Gratis" (T-E7-45)', async () => {
    const paid = SHIPPING.SANTA_FE;
    SHIPPING.SANTA_FE = quote('SANTA_FE', 0);
    try {
      stubGets();
      renderRoute('/checkout');

      await screen.findByRole('heading', { name: es.checkout.shippingTitle });
      await fillShipping({});
      await chooseProvince('SANTA_FE');
      await waitFor(() => {
        expect(totalOfSummary()).toHaveTextContent(/^\$\s25\.000$/);
      });
      await userEvent.click(next());
      await userEvent.click(await screen.findByRole('button', { name: es.checkout.toReview }));
      await screen.findByRole('heading', { name: es.checkout.reviewTitle });

      expect(screen.getByText(es.checkout.deliveryMethod(es.checkout.free))).toBeInTheDocument();
    } finally {
      SHIPPING.SANTA_FE = paid;
    }
  });

  it('given MercadoPago chosen, when the review shows, then the payment block has its name and the hint of step 2 (T-E7-45)', async () => {
    stubGets();
    renderRoute('/checkout');

    await goToReview();

    const block = reviewBlock(es.checkout.paymentMethod);
    expect(block).toHaveTextContent(es.checkout.providers.MERCADOPAGO.name);
    expect(block).toHaveTextContent(es.checkout.providers.MERCADOPAGO.hint);
  });

  it('given the review, when the buyer taps the terms sentence, then the checkbox is ticked (T-E7-45)', async () => {
    stubGets();
    renderRoute('/checkout');
    await goToReview();

    await userEvent.click(screen.getByText(es.checkout.termsBefore.trim(), { exact: false }));

    expect(screen.getByRole('checkbox')).toBeChecked();
  });

  it('given the review without the terms accepted, when the button is pressed, then nothing is sent and the checkbox says why', async () => {
    stubGets();
    const post = stubPost(placed(PAYMENT_URL));
    renderRoute('/checkout');
    await goToReview();

    await userEvent.click(confirmButton());

    expect(post).not.toHaveBeenCalled();
    expect(screen.getByRole('checkbox')).toHaveFocus();
    expect(screen.getByRole('checkbox')).toHaveAccessibleDescription(es.checkout.termsRequired);
  });

  it('given step 2, when the steps are read, then "Envío" is completed and "Pago" is the current one', async () => {
    stubGets();
    renderRoute('/checkout');

    await goToPaymentStep();

    const steps = within(screen.getByRole('list', { name: es.checkout.steps })).getAllByRole('listitem');
    expect(steps.map((step) => step.textContent)).toEqual([
      `${es.checkout.stepNames[1]}, ${es.checkout.stepDone}`,
      `2${es.checkout.stepNames[2]}`,
      `3${es.checkout.stepNames[3]}`,
    ]);
    expect(steps[0]).toHaveTextContent(es.checkout.stepDone);
    expect(steps[1]).toHaveAttribute('aria-current', 'step');
    expect(steps[2]).not.toHaveAttribute('aria-current');
  });

  it('given typed data, when "Volver al carrito" is chosen and the panel closes, then the data is still there', async () => {
    stubGets();
    renderRoute('/checkout');
    await screen.findByRole('heading', { name: es.checkout.shippingTitle });
    await fillShipping();

    await userEvent.click(summary().getByRole('button', { name: es.checkout.backToCart }));
    const panel = await screen.findByRole('dialog', { name: es.cart.title });
    await userEvent.click(within(panel).getByRole('button', { name: es.cart.close }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: es.cart.title })).not.toBeInTheDocument();
    });
    expect(field(es.checkout.fields.firstName)).toHaveValue('Ana');
    expect(field(es.checkout.fields.street)).toHaveValue('San Martín');
  });

  it('given a product without colors, when the summary shows, then its line has the size alone (T-E1-34)', async () => {
    const item = cartItem();
    stubGets(cart([{ ...item, product: { ...item.product, size: 'Único', color: 'Único' } }]));
    renderRoute('/checkout');

    await screen.findByRole('complementary', { name: es.checkout.summaryTitle });
    expect(summary().getByText('Talle único')).toBeInTheDocument();
    expect(summary().queryByText(/Único · /)).not.toBeInTheDocument();
  });

  it('given an item with 4 units, when the summary shows, then it reads the quantity and the line amount the server priced', async () => {
    stubGets(cart([cartItem({ quantity: 4, unitPriceCents: 5_490_000 })]));
    renderRoute('/checkout');

    await screen.findByRole('complementary', { name: es.checkout.summaryTitle });
    const item = within(summary().getByText(es.checkout.itemQuantity(4)).closest('li') as HTMLElement);
    expect(item.getByText(es.checkout.itemDetail('Rosa', 'Talle M'))).toBeInTheDocument();
    expect(item.getByText(formatMoney(21_960_000).replace(/\s/g, ' '))).toBeInTheDocument();
  });
});

const ANA = {
  id: '00000000-0000-0000-0000-000000000001',
  email: 'ana@example.com',
  name: 'Ana María Gómez',
  phone: '3424567890',
};

function savedAddress(id: number, street: string, primary: boolean) {
  return {
    id: `00000000-0000-0000-0000-0000000001${String(id).padStart(2, '0')}`,
    street,
    number: '1234',
    floor: '3',
    apartment: null,
    city: 'Santa Fe',
    province: 'SANTA_FE',
    postalCode: 'S3000ABC',
    primary,
  };
}

/** GET answers for a signed-in customer with this address book; the rest as stubGets. */
function stubCustomerGets(addresses: unknown[], customer: unknown = ANA) {
  return vi.spyOn(api, 'GET').mockImplementation(
    withHeader(
      (path: string, options?: { params?: { query?: { province?: string } } }) => {
        if (path === '/api/account/addresses') {
          return Promise.resolve(answer(200, addresses));
        }
        if (path === '/api/checkout/shipping-cost') {
          return Promise.resolve(SHIPPING[options?.params?.query?.province ?? '']);
        }
        if (path === '/api/checkout/payment-providers') {
          return Promise.resolve(MODO_OFF);
        }
        return Promise.resolve(path === '/api/cart' ? cart([cartItem()]) : NO_CART);
      },
      answer(200, customer),
    ),
  );
}

const addressChoice = (name: string | RegExp) => screen.getByRole('radio', { name });

/** Goes from step 1 as it is to the confirmation, accepting the terms. */
async function confirmFromShipping() {
  await waitFor(() => {
    expect(totalOfSummary()).toHaveTextContent(/^\$\s29\.500$/);
  });
  await userEvent.click(next());
  await userEvent.click(await screen.findByRole('button', { name: es.checkout.toReview }));
  await screen.findByRole('heading', { name: es.checkout.reviewTitle });
  await acceptAndConfirm();
}

describe('the embroidered checkout (T-E7-132)', { timeout: 30_000 }, () => {
  it('given the summary folded on a phone, when its button is pressed, then it opens and says so', async () => {
    stubGets();
    renderRoute('/checkout');

    // jsdom reads no media query: the button is of the phone's layout, so it has no role here.
    const toggle = (await screen.findByText(/^Ver resumen · \$\s25\.000$/)).closest('button');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    const folded = document.getElementById(toggle?.getAttribute('aria-controls') ?? '');
    expect(folded).not.toHaveAttribute('data-open');
    if (toggle !== null) {
      fireEvent.click(toggle);
    }
    expect(screen.getByText(es.checkout.hideSummary).closest('button')).toHaveAttribute('aria-expanded', 'true');
    expect(folded).toHaveAttribute('data-open');
  });

  it('given empty fields, when going on, then each error is beside its field, tied to it and with an icon that is not read', async () => {
    stubGets();
    renderRoute('/checkout');
    await userEvent.click(await screen.findByRole('button', { name: es.checkout.toPayment }));

    const dni = screen.getByLabelText(es.checkout.fields.nationalId);
    expect(dni).toBeInvalid();
    expect(dni).toHaveAccessibleDescription(es.checkout.errors.nationalId);
    expect(screen.getByText(es.checkout.errors.nationalId).querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(dni).toHaveAttribute('inputmode', 'numeric');
    // T-E7-134: capitals by default, on the text keyboard, since a postal code may have letters.
    expect(field(es.checkout.fields.postalCode)).toHaveAttribute('autocapitalize', 'characters');
    expect(field(es.checkout.fields.postalCode)).toHaveAttribute('inputmode', 'text');
  });
});

describe('checkout with prefilled data (UC-21, T-E4-06)', { timeout: 30_000 }, () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given a customer with a primary address, when it opens the checkout, then that address is selected and its data prefilled', async () => {
    stubCustomerGets([savedAddress(1, 'Rivadavia', false), savedAddress(2, 'San Martín', true)]);
    renderRoute('/checkout');

    await waitFor(() => {
      expect(addressChoice(/^San Martín 1234, piso 3/)).toBeChecked();
    });
    expect(addressChoice(/^Rivadavia 1234/)).not.toBeChecked();
    expect(addressChoice(es.checkout.otherAddress)).not.toBeChecked();
    expect(field(es.checkout.fields.firstName)).toHaveValue('Ana');
    expect(field(es.checkout.fields.lastName)).toHaveValue('María Gómez');
    expect(field(es.checkout.fields.email)).toHaveValue('ana@example.com');
    expect(field(es.checkout.fields.phone)).toHaveValue('3424567890');
    expect(field(es.checkout.fields.nationalId)).toHaveValue('');
    expect(screen.queryByLabelText(es.checkout.fields.street)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(es.checkout.saveAddress)).not.toBeInTheDocument();
  });

  it('given a saved address chosen, when the customer confirms, then the order carries that address and saves nothing', async () => {
    stubCustomerGets([savedAddress(1, 'San Martín', true)]);
    const post = stubPost(placed(PAYMENT_URL));
    renderRoute('/checkout');
    await waitFor(() => {
      expect(addressChoice(/^San Martín 1234/)).toBeChecked();
    });
    await userEvent.type(field(es.checkout.fields.nationalId), '30123456');

    await confirmFromShipping();

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith('/api/checkout', {
        params: { header: { 'Idempotency-Key': expect.stringMatching(UUID) as unknown } },
        fetch: expect.any(Function) as unknown,
        body: {
          buyer: {
            firstName: 'Ana',
            lastName: 'María Gómez',
            email: 'ana@example.com',
            phone: '3424567890',
            nationalId: '30123456',
          },
          address: {
            street: 'San Martín',
            number: '1234',
            floor: '3',
            city: 'Santa Fe',
            province: 'SANTA_FE',
            postalCode: 'S3000ABC',
          },
          paymentProvider: 'MERCADOPAGO',
          acceptedTerms: true,
        },
      });
    });
  });

  it('given another address, when the customer types one and asks to save it, then the order saves it to the book', async () => {
    stubCustomerGets([savedAddress(1, 'San Martín', true)]);
    const post = stubPost(placed(PAYMENT_URL));
    renderRoute('/checkout');
    await waitFor(() => {
      expect(addressChoice(/^San Martín 1234/)).toBeChecked();
    });

    await userEvent.click(addressChoice(es.checkout.otherAddress));

    expect(field(es.checkout.fields.street)).toHaveValue('');
    expect(field(es.checkout.fields.province)).toHaveTextContent(es.checkout.chooseProvince);
    expect(screen.getByLabelText(es.checkout.saveAddress)).not.toBeChecked();
    await userEvent.type(field(es.checkout.fields.nationalId), '30123456');
    await userEvent.type(field(es.checkout.fields.street), 'Rivadavia');
    await userEvent.type(field(es.checkout.fields.number), '550');
    await userEvent.type(field(es.checkout.fields.city), 'Rosario');
    await userEvent.type(field(es.checkout.fields.postalCode), '2000');
    await chooseProvince('SANTA_FE');
    await userEvent.click(screen.getByLabelText(es.checkout.saveAddress));
    await confirmFromShipping();

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith('/api/checkout', {
        params: { header: { 'Idempotency-Key': expect.stringMatching(UUID) as unknown } },
        fetch: expect.any(Function) as unknown,
        body: {
          buyer: {
            firstName: 'Ana',
            lastName: 'María Gómez',
            email: 'ana@example.com',
            phone: '3424567890',
            nationalId: '30123456',
          },
          address: { street: 'Rivadavia', number: '550', city: 'Rosario', province: 'SANTA_FE', postalCode: '2000' },
          paymentProvider: 'MERCADOPAGO',
          acceptedTerms: true,
          saveAddress: true,
        },
      });
    });
  });

  it('given a customer without addresses or a phone, when it opens the checkout, then it types the address and may save it', async () => {
    stubCustomerGets([], { ...ANA, phone: null });
    renderRoute('/checkout');

    expect(await screen.findByLabelText(es.checkout.saveAddress)).not.toBeChecked();
    expect(field(es.checkout.fields.firstName)).toHaveValue('Ana');
    expect(field(es.checkout.fields.lastName)).toHaveValue('María Gómez');
    expect(field(es.checkout.fields.phone)).toHaveValue('');
    expect(screen.queryByRole('group', { name: es.checkout.savedAddresses })).not.toBeInTheDocument();
    expect(field(es.checkout.fields.street)).toHaveValue('');
  });

  it('given a full address book, when the customer types another address, then it is not offered to save it', async () => {
    stubCustomerGets(Array.from({ length: 10 }, (_, i) => savedAddress(i, `Calle ${String(i)}`, i === 0)));
    renderRoute('/checkout');
    await waitFor(() => {
      expect(addressChoice(/^Calle 0 1234/)).toBeChecked();
    });

    await userEvent.click(addressChoice(es.checkout.otherAddress));

    expect(field(es.checkout.fields.street)).toBeInTheDocument();
    expect(screen.queryByLabelText(es.checkout.saveAddress)).not.toBeInTheDocument();
  });

  it('given a guest, when it opens the checkout, then nothing is prefilled and no address is offered', async () => {
    stubGets();
    renderRoute('/checkout');

    await screen.findByRole('heading', { name: es.checkout.shippingTitle });

    expect(field(es.checkout.fields.firstName)).toHaveValue('');
    expect(field(es.checkout.fields.lastName)).toHaveValue('');
    expect(screen.queryByRole('group', { name: es.checkout.savedAddresses })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(es.checkout.saveAddress)).not.toBeInTheDocument();
  });

  it('given a guest on step 1 (T-E7-10), when it looks for its account, then it can sign in and come back', async () => {
    stubGets();
    renderRoute('/checkout');

    const signIn = await screen.findByRole('link', { name: es.checkout.signIn });

    expect(signIn).toHaveAttribute('href', '/cuenta/ingresar?volver=%2Fcheckout');
  });

  it('given a signed-in customer, when it opens the checkout, then it is not offered to sign in', async () => {
    stubCustomerGets([]);
    renderRoute('/checkout');

    expect(await screen.findByLabelText(es.checkout.saveAddress)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: es.checkout.signIn })).not.toBeInTheDocument();
  });
});

const DRAFT_KEY = 'pijamaparty.checkout.draft';

describe('checkout steps in the history and draft in the tab (T-E3-38)', { timeout: 30_000 }, () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given the review, when the browser goes back and forward, then each step shows with its data and its heading focused', async () => {
    stubGets();
    const { router } = renderRoute('/checkout');
    await goToReview();

    await act(() => router.navigate(-1));
    expect(await screen.findByRole('heading', { name: es.checkout.paymentTitle })).toHaveFocus();
    await act(() => router.navigate(-1));
    expect(await screen.findByRole('heading', { name: es.checkout.shippingTitle })).toHaveFocus();
    expect(field(es.checkout.fields.nationalId)).toHaveValue('30123456');
    await act(() => router.navigate(1));
    expect(await screen.findByRole('heading', { name: es.checkout.paymentTitle })).toHaveFocus();
    expect(router.state.location.pathname).toBe('/checkout');
  });

  it('given "Editar" on the review, when the browser goes back from step 1, then it leaves the checkout', async () => {
    stubGets();
    const { router } = renderRoute('/buscar');
    await act(() => router.navigate('/checkout'));
    await goToReview();

    await userEvent.click(
      screen.getByRole('button', { name: es.checkout.editLabel(es.checkout.contactAndShipping) }),
    );
    expect(await screen.findByRole('heading', { name: es.checkout.shippingTitle })).toHaveFocus();
    await waitFor(() => {
      expect(router.state.location.state).toBeNull();
    });
    await act(() => router.navigate(-1));

    expect(router.state.location.pathname).toBe('/buscar');
  });

  it('given step 1 changed after going back, when the browser goes forward, then step 1 stays until "Continuar"', async () => {
    stubGets();
    const { router } = renderRoute('/checkout');
    await goToPaymentStep();
    await act(() => router.navigate(-1));
    await userEvent.clear(await screen.findByLabelText(es.checkout.fields.nationalId));

    await act(() => router.navigate(1));

    expect(screen.getByRole('heading', { name: es.checkout.shippingTitle })).toBeInTheDocument();
    await userEvent.type(field(es.checkout.fields.nationalId), '30123456');
    expect(screen.getByRole('heading', { name: es.checkout.shippingTitle })).toBeInTheDocument();
    await userEvent.click(next());
    expect(await screen.findByRole('heading', { name: es.checkout.paymentTitle })).toBeInTheDocument();
  });

  it('given the review left for another page, when the buyer goes back, then step 1 has the data except the DNI', async () => {
    stubGets();
    const { router } = renderRoute('/checkout');
    await goToReview();
    expect(sessionStorage.getItem(DRAFT_KEY)).not.toContain('30123456');
    expect(sessionStorage.getItem(DRAFT_KEY)).not.toContain('nationalId');

    await act(() => router.navigate('/terminos'));
    await act(() => router.navigate(-1));

    expect(await screen.findByLabelText(es.checkout.fields.email)).toHaveValue('ana@example.com');
    expect(field(es.checkout.fields.street)).toHaveValue('San Martín');
    expect(field(es.checkout.fields.province)).toHaveTextContent(es.provinces.SANTA_FE);
    expect(field(es.checkout.fields.nationalId)).toHaveValue('');
    await waitFor(() => {
      expect(router.state.location.state).toBeNull();
    });
  });

  it('given a draft, when the order is placed, then nothing of it stays in the browser', async () => {
    stubGets();
    stubPost(placed(null, true));
    const { router } = renderRoute('/checkout');
    await goToReview();
    expect(sessionStorage.getItem(DRAFT_KEY)).toContain('ana@example.com');

    await acceptAndConfirm();

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/pedido/${TOKEN}`);
    });
    expect(sessionStorage.getItem(DRAFT_KEY)).toBeNull();
  });

  it('given a saved address chosen, when the customer comes back, then the same address is chosen', async () => {
    stubCustomerGets([savedAddress(1, 'Rivadavia', false), savedAddress(2, 'San Martín', true)]);
    const { router } = renderRoute('/checkout');
    await userEvent.click(await screen.findByRole('radio', { name: /^Rivadavia 1234/ }));

    await act(() => router.navigate('/terminos'));
    await act(() => router.navigate(-1));

    await waitFor(() => {
      expect(addressChoice(/^Rivadavia 1234/)).toBeChecked();
    });
  });

  it('given a customer on the checkout, when it signs out, then nothing of the draft stays or comes back', async () => {
    stubCustomerGets([]);
    const { client } = renderRoute('/checkout');
    await waitFor(() => {
      expect(sessionStorage.getItem(DRAFT_KEY)).toContain('ana@example.com');
    });

    act(() => {
      forgetAccount(client);
    });
    await userEvent.type(field(es.checkout.fields.street), 'Mitre');

    expect(sessionStorage.getItem(DRAFT_KEY)).toBeNull();
  });

  it('given step 2, when "Iniciar compra" is pressed in the cart panel, then the buyer stays on step 2', async () => {
    stubGets();
    renderRoute('/checkout');
    await goToPaymentStep();

    await userEvent.click(screen.getByRole('button', { name: es.checkout.backToCart }));
    await userEvent.click(await screen.findByRole('button', { name: es.cart.startCheckout }));

    expect(screen.getByRole('heading', { name: es.checkout.paymentTitle })).toBeInTheDocument();
  });

  it('given a draft that cannot be read, when the checkout opens, then it starts empty', async () => {
    sessionStorage.setItem(DRAFT_KEY, '{"form":{"email":7,"province":"MARTE"},"provider":"OTRO"');
    stubGets();
    renderRoute('/checkout');

    expect(await screen.findByLabelText(es.checkout.fields.email)).toHaveValue('');
  });
});
