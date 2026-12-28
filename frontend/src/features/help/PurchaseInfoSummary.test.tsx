import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api/client.ts';
import { es } from '../../i18n/es.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import {
  answer,
  detailOrNoReviews,
  detailVariant,
  MERCADOPAGO_ONLY,
  NO_CART,
  NO_SHIPPING_RATES,
  PAYMENT_PROVIDERS_PATH,
  productDetail,
  SHIPPING_RATES_PATH,
  withHeader,
} from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';

const messages = es.faq.summary;

/** An amount as Testing Library reads it: the non-breaking space after the sign becomes a plain one. */
const shown = (cents: number) => formatMoney(cents).replace(/\s/g, ' ');

/** The product page, with the given shipping rates and payment providers. */
function stubPage(rates: unknown, providers: unknown = MERCADOPAGO_ONLY, detail?: unknown) {
  return vi.spyOn(api, 'GET').mockImplementation(withHeader((path: string) => {
    if (path === SHIPPING_RATES_PATH) {
      return Promise.resolve(rates);
    }
    if (path === PAYMENT_PROVIDERS_PATH) {
      return Promise.resolve(providers);
    }
    return Promise.resolve(path === '/api/cart' ? NO_CART : detailOrNoReviews(path, detail));
  }));
}

/** The titles of the benefits, in order. */
function titles() {
  return [...document.querySelectorAll('.trust-badge-title')].map((title) => title.textContent);
}

async function summary() {
  return within(await screen.findByRole('region', { name: messages.label }));
}

describe('the purchase summary of the product page (RNF-31.6, T-E5-12)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('given free shipping and MODO switched on, when a product opens, then the summary shows both, the carrier and the link', async () => {
    stubPage(answer(200, { zones: [], freeShippingThresholdCents: 5_000_000 }),
      answer(200, { providers: ['MERCADOPAGO', 'MODO'] }));

    renderRoute('/producto/luna');

    const box = await summary();
    expect(await box.findByText(messages.freeFrom(shown(5_000_000)))).toBeInTheDocument();
    expect(box.getByText(messages.carrier)).toBeInTheDocument();
    expect(await box.findByText(messages.payWith('Mercado Pago o MODO'))).toBeInTheDocument();
    expect(box.getByRole('link', { name: messages.link })).toHaveAttribute('href', '/preguntas-frecuentes');
  });

  it('given no free shipping, when a product opens, then the summary leaves the threshold out', async () => {
    stubPage(NO_SHIPPING_RATES);

    renderRoute('/producto/luna');

    const box = await summary();
    expect(await box.findByText(messages.payWith('Mercado Pago'))).toBeInTheDocument();
    expect(titles()).toEqual([messages.carrier, messages.payWith('Mercado Pago'), messages.withdrawal, messages.tracking]);
    expect(box.queryByText(/Envío gratis/)).not.toBeInTheDocument();
  });

  it('given the costs and the providers fail to load, when a product opens, then the summary keeps the rest and the link', async () => {
    stubPage(answer(500), answer(500));

    renderRoute('/producto/luna');

    const box = await summary();
    expect(box.getByRole('link', { name: messages.link })).toBeInTheDocument();
    await waitFor(() => {
      expect(titles()).toEqual([messages.carrier, messages.withdrawal, messages.tracking]);
    });
  });

  it('given the payment methods still loading, when a product opens, then their place is held so nothing moves (T-E7-135)', async () => {
    stubPage(NO_SHIPPING_RATES, new Promise(() => undefined));

    renderRoute('/producto/luna');

    const box = await summary();
    expect(box.getByText(messages.payWith('Mercado Pago')).closest('.trust-badge')).toHaveClass('waiting');
  });

  it('given a product to buy, when it opens, then the delivery times are those of "Envíos y entregas" (T-E7-135)', async () => {
    stubPage(NO_SHIPPING_RATES);

    renderRoute('/producto/luna');

    const box = await summary();
    for (const { place, days } of messages.deliveryTimes) {
      expect(box.getByText(place, { selector: 'strong' }).parentElement).toHaveTextContent(`${place} ${days}`);
      expect(es.faq.delivery.answer).toContain(days);
    }
    expect(box.getByText(messages.deliverySince)).toBeInTheDocument();
  });

  it('given a product with no stock, when it opens, then no delivery time is promised (T-E7-135)', async () => {
    stubPage(NO_SHIPPING_RATES, MERCADOPAGO_ONLY, answer(200, productDetail({ variants: [detailVariant('M', 'Rosa', 0)] })));

    renderRoute('/producto/luna');

    const box = await summary();
    expect(box.queryByText(messages.carrier)).not.toBeInTheDocument();
    expect(box.queryByText(messages.deliverySince)).not.toBeInTheDocument();
    expect(box.queryByText('Santa Fe')).not.toBeInTheDocument();
    expect(box.getByText(messages.tracking)).toBeInTheDocument();
  });
});
