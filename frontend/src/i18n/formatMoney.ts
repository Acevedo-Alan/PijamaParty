const whole = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
const withCents = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 2 });

/**
 * A price as the shop shows it, rounded to the peso (T-E7-159): only to read. What is charged keeps its cents
 * (`formatMoney`: the checkout and the orders).
 */
export function formatPrice(cents: number): string {
  return whole.format(Math.round(cents / 100));
}

/** How much is still missing to reach an amount, rounded up so it never says less than what is needed. */
export function formatMissing(cents: number): string {
  return whole.format(Math.ceil(cents / 100));
}

/** An amount in cents (the API's Money) as Argentine pesos; cents are shown only when there are some. */
export function formatMoney(cents: number): string {
  return cents % 100 === 0 ? whole.format(cents / 100) : withCents.format(cents / 100);
}
