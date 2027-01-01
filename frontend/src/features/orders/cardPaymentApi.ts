import { api } from '../../api/client.ts';
import { fetchWithoutLimit } from '../../api/timeLimit.ts';
import type { components } from '../../api/schema.d.ts';

/** Why MercadoPago rejected a card (UC-14, T-E3-29); the page says each one plainly. */
export type CardRejection = NonNullable<components['schemas']['CardPaymentResponse']['rejection']>;

/** POST /api/orders/{token}/card-payment: the charge's result, or why nothing was charged. */
export type CardPaymentAnswer =
  | { status: 'approved' }
  | { status: 'inProcess' }
  | { status: 'rejected'; reason: CardRejection }
  | { status: 'notPayable' }
  | { status: 'chargeInProgress' }
  | { status: 'providerUnavailable' }
  | { status: 'tooManyAttempts' }
  | { status: 'notFound' };

/** Credit or debit (T-E3-34): MercadoPago's Orders API needs it with the card. */
export type CardType = components['schemas']['CardPaymentRequest']['paymentType'];

/**
 * T-E3-34: credit or debit, as the card form's `additionalData.paymentTypeId` tells. The SDK marks it optional: without
 * it, MercadoPago's own debit brands (`debvisa`, `debmaster`, `debcabal`, `maestro`) are debit and the rest credit.
 */
export function cardTypeOf(paymentTypeId: string | undefined, paymentMethodId: string): CardType {
  if (paymentTypeId === 'credit_card' || paymentTypeId === 'debit_card') {
    return paymentTypeId;
  }
  return paymentMethodId.startsWith('deb') || paymentMethodId === 'maestro' ? 'debit_card' : 'credit_card';
}

/** What MercadoPago's card form gives for the card: never the card itself, a single-use token. */
export interface CardDetails {
  cardToken: string;
  paymentMethodId: string;
  paymentType: CardType;
  issuerId: string | null;
  installments: number;
  identificationType: string;
  identificationNumber: string;
}

/**
 * Charges the card for the order's total (the server's, never an amount from here). `idempotencyKey` is one per
 * submit of the form: a network retry of the same submit never charges twice (RNF-20).
 */
export async function payWithCard(token: string, idempotencyKey: string, card: CardDetails): Promise<CardPaymentAnswer> {
  const { data, error, response } = await api.POST('/api/orders/{token}/card-payment', {
    params: { path: { token }, header: { 'Idempotency-Key': idempotencyKey } },
    body: {
      cardToken: card.cardToken,
      paymentMethodId: card.paymentMethodId,
      paymentType: card.paymentType,
      ...(card.issuerId === null ? {} : { issuerId: card.issuerId }),
      installments: card.installments,
      identificationType: card.identificationType,
      identificationNumber: card.identificationNumber,
    },
    // A charge is never given up from here: its answer is waited for.
    fetch: fetchWithoutLimit,
  });
  if (data !== undefined) {
    switch (data.status) {
      case 'APPROVED':
        return { status: 'approved' };
      case 'IN_PROCESS':
        return { status: 'inProcess' };
      case 'REJECTED':
        return { status: 'rejected', reason: data.rejection ?? 'OTHER' };
      default:
        throw new Error('A card payment without a status');
    }
  }
  switch (response.status) {
    case 409:
      // T-E3-32: another charge of the order is in progress or in review; the order is still payable.
      return isChargeInProgress(error) ? { status: 'chargeInProgress' } : { status: 'notPayable' };
    case 503:
      return { status: 'providerUnavailable' };
    case 429:
      return { status: 'tooManyAttempts' };
    case 404:
      return { status: 'notFound' };
    default:
      throw new Error(`The card payment failed with status ${String(response.status)}`);
  }
}

function isChargeInProgress(problem: unknown): boolean {
  return typeof problem === 'object' && problem !== null && 'problem' in problem && problem.problem === 'CHARGE_IN_PROGRESS';
}

/** What the card form needs: MercadoPago's public key, and whether its account is another way to pay (T-E3-44). */
export interface CardFormSettings {
  publicKey: string;
  accountEnabled: boolean;
}

/** The settings of MercadoPago's card form (T-E3-29); null when the store has no public key configured. */
export async function fetchCardFormSettings(signal?: AbortSignal): Promise<CardFormSettings | null> {
  const { data, response } = await api.GET('/api/checkout/payment-providers', { signal: signal ?? null });
  if (data === undefined) {
    throw new Error(`The payment providers failed with status ${String(response.status)}`);
  }
  const publicKey = data.mercadoPagoPublicKey ?? null;
  return publicKey === null ? null : { publicKey, accountEnabled: data.mercadoPagoAccountEnabled ?? false };
}
