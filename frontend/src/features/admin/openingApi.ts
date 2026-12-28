import { api } from '../../api/client.ts';

/**
 * T-E8-43: whether buyers can pay with MercadoPago, from the read the checkout makes: the provider is on and its card
 * form has a public key. Only the yes or no leaves this function, never the key.
 */
export async function fetchMercadoPagoReady(signal?: AbortSignal): Promise<boolean> {
  const { data, response } = await api.GET('/api/checkout/payment-providers', { signal: signal ?? null });
  if (data === undefined) {
    throw new Error(`The payment providers failed with status ${String(response.status)}`);
  }
  return data.providers?.includes('MERCADOPAGO') === true && (data.mercadoPagoPublicKey ?? '') !== '';
}
