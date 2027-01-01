import { CLOCK_CONTROL_URL, MERCADOPAGO_STUB_PORT, RESEND_STUB_PORT } from '../stubs/settings.ts';

/**
 * What the tests read from or do to the test doubles, never to the store itself: the backend's adjustable clock
 * (E2eConfiguration) and the provider stubs.
 */

const MERCADOPAGO_STUB = `http://127.0.0.1:${String(MERCADOPAGO_STUB_PORT)}`;
const RESEND_STUB = `http://127.0.0.1:${String(RESEND_STUB_PORT)}`;

async function ok(response: Response): Promise<Response> {
  if (!response.ok) {
    throw new Error(`${response.url} answered ${String(response.status)}: ${await response.text()}`);
  }
  return response;
}

/** Moves the clock the application reads forward. */
export async function advanceClock(minutes: number): Promise<void> {
  await ok(await fetch(`${CLOCK_CONTROL_URL}/clock/advance?minutes=${String(minutes)}`, { method: 'POST' }));
}

/** Brings the clock back to the system time. */
export async function resetClock(): Promise<void> {
  await ok(await fetch(`${CLOCK_CONTROL_URL}/clock/reset`, { method: 'POST' }));
}

export interface SentEmail {
  id: string;
  to: string;
  subject: string;
  /** The href of every link in the email, in order. */
  links: string[];
}

/** The emails the store sent to one address through the Resend stub. */
export async function emailsTo(address: string): Promise<SentEmail[]> {
  const response = await ok(await fetch(`${RESEND_STUB}/__e2e/emails?to=${encodeURIComponent(address)}`));
  return (await response.json()) as SentEmail[];
}

export interface StubPayment {
  /** MercadoPago's order id (ORD…, T-E3-34). */
  id: string;
  status: 'approved' | 'rejected' | 'refunded' | 'partially_refunded' | 'charged_back';
  externalReference: string;
  /** Pesos with two decimals, as the Orders API writes them. */
  amount: string;
  /** T-E3-41: what the store sent with the charge. */
  sent?: {
    payer?: { first_name?: string; last_name?: string; phone?: { number?: string }; address?: Record<string, string> };
    items?: { title: string; unit_price: string; quantity: number }[];
    transactions?: { payments?: { payment_method?: { statement_descriptor?: string } }[] };
  };
}

/** The payments made at the MercadoPago stub for one order number. */
export async function paymentsOf(orderNumber: number): Promise<StubPayment[]> {
  const response = await ok(
    await fetch(`${MERCADOPAGO_STUB}/__e2e/payments?externalReference=${String(orderNumber)}`),
  );
  return (await response.json()) as StubPayment[];
}

/** T-E3-42: what happens to a paid order at MercadoPago afterwards; it notifies it, and this answers the store's status. */
export async function becomes(paymentId: string, change: 'refunded' | 'partially_refunded' | 'charged_back'): Promise<number> {
  const response = await ok(
    await fetch(`${MERCADOPAGO_STUB}/__e2e/payments/${paymentId}/becomes?status=${change}`, { method: 'POST' }),
  );
  return ((await response.json()) as { status: number }).status;
}

/** T-E3-42: another approved payment of a store order, in pesos, not notified yet; answers its id. */
export async function payAgain(orderNumber: number, pesos: number): Promise<string> {
  const response = await ok(
    await fetch(`${MERCADOPAGO_STUB}/__e2e/payments`, {
      method: 'POST',
      body: JSON.stringify({ externalReference: String(orderNumber), amount: pesos }),
    }),
  );
  return ((await response.json()) as { paymentId: string }).paymentId;
}

/** Delivers a payment's Webhooks notification once more, as MercadoPago does; returns the store's HTTP status. */
export async function notifyAgain(paymentId: string): Promise<number> {
  const response = await ok(await fetch(`${MERCADOPAGO_STUB}/__e2e/payments/${paymentId}/notify`, { method: 'POST' }));
  return ((await response.json()) as { status: number }).status;
}
