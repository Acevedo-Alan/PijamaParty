import { initMercadoPago } from '@mercadopago/sdk-react';
import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CardPaymentForm from './CardPaymentForm.tsx';

vi.mock('@mercadopago/sdk-react', () => ({ initMercadoPago: vi.fn(), CardPayment: () => null }));

function pageWithNonce(nonce: string) {
  const meta = document.createElement('meta');
  meta.setAttribute('property', 'csp-nonce');
  meta.setAttribute('nonce', nonce);
  document.head.append(meta);
}

function open(publicKey: string) {
  const nothing = () => undefined;
  render(<CardPaymentForm publicKey={publicKey} amountCents={100} onSubmit={() => Promise.resolve()} onReady={nothing} onFailure={nothing} />);
}

describe("the card form and the page's security policy (T-E3-43)", () => {
  afterEach(() => {
    document.head.querySelector('meta[property="csp-nonce"]')?.remove();
    vi.mocked(initMercadoPago).mockClear();
  });

  it('given the nonce of the page, when the form starts, then MercadoPago gets it for its device script', () => {
    pageWithNonce('0f8fad5b-d9cb-469f-a165-70867728950e');
    open('KEY-1');

    expect(initMercadoPago).toHaveBeenCalledWith('KEY-1', {
      locale: 'es-AR',
      deviceProfileCspNonce: '0f8fad5b-d9cb-469f-a165-70867728950e',
    });
  });

  it('given the template nobody filled in, as in development, when the form starts, then it starts without a nonce', () => {
    pageWithNonce('{{placeholder `http.request.uuid`}}');
    open('KEY-2');

    expect(initMercadoPago).toHaveBeenCalledWith('KEY-2', { locale: 'es-AR' });
  });
});
