import { CENTS_PER_PESO } from './listingCriteria.ts';

/** The price slider moves by this many pesos, and its two handles stay at least this far apart (T-E7-128). */
export const PRICE_STEP = 500;
/** What Page Up and Page Down move. */
export const PRICE_PAGE = PRICE_STEP * 10;
/** The bars drawn behind the slider. */
const BARS = 24;

/** The slider's ends in pesos: the catalog's lowest and highest price, out to the nearest step. */
export interface PriceLimits {
  low: number;
  high: number;
}

export function priceLimits(range: { minCents: number; maxCents: number }): PriceLimits {
  const step = PRICE_STEP * CENTS_PER_PESO;
  return {
    low: Math.floor(range.minCents / step) * PRICE_STEP,
    high: Math.ceil(range.maxCents / step) * PRICE_STEP,
  };
}

/** A handle's place in the limits, on a step; what a field says between two steps goes to the nearest one. */
export function onScale(pesos: number, { low, high }: PriceLimits): number {
  return Math.min(high, Math.max(low, Math.round(pesos / PRICE_STEP) * PRICE_STEP));
}

/** "6 mil pesos", "6 mil 500 pesos": how a price is said aloud, instead of "6000". */
export function spokenPesos(pesos: number): string {
  const thousands = Math.floor(pesos / 1000);
  const rest = pesos % 1000;
  const words = [
    ...(thousands === 0 ? [] : [thousands === 1 ? 'mil' : `${String(thousands)} mil`]),
    ...(rest === 0 && thousands > 0 ? [] : [String(rest)]),
  ];
  return `${words.join(' ')} pesos`;
}

export interface PriceCount {
  cents: number;
  products: number;
}

/** How many of the products have a price in the range, both ends included (UC-02). */
export function countInRange(prices: readonly PriceCount[], minCents = 0, maxCents = Number.POSITIVE_INFINITY): number {
  return prices.reduce(
    (count, { cents, products }) => (cents >= minCents && cents <= maxCents ? count + products : count),
    0,
  );
}

/** The histogram: the products of each of the bars the limits are cut into. */
export function priceBars(prices: readonly PriceCount[], { low, high }: PriceLimits): number[] {
  const bars = Array.from({ length: BARS }, () => 0);
  for (const { cents, products } of prices) {
    const at = Math.floor(((cents / CENTS_PER_PESO - low) / (high - low)) * BARS);
    const bar = Math.min(BARS - 1, Math.max(0, at));
    bars[bar] = (bars[bar] ?? 0) + products;
  }
  return bars;
}
