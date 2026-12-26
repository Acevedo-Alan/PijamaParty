import { CENTS_PER_PESO, type ProductFilters, WHOLE_PESOS } from './listingCriteria.ts';

/** The panel's choices before "Ver resultados": prices stay as typed, in whole pesos. */
export interface Draft extends Omit<ProductFilters, 'minPriceCents' | 'maxPriceCents'> {
  minPesos: string;
  maxPesos: string;
}

export type PriceProblem = 'invalid' | 'range' | null;

export function toDraft({ minPriceCents, maxPriceCents, ...values }: ProductFilters): Draft {
  return {
    ...values,
    minPesos: minPriceCents === undefined ? '' : String(Math.floor(minPriceCents / CENTS_PER_PESO)),
    maxPesos: maxPriceCents === undefined ? '' : String(Math.floor(maxPriceCents / CENTS_PER_PESO)),
  };
}

function toCents(pesos: string): number | undefined | 'invalid' {
  if (pesos === '') {
    return undefined;
  }
  return WHOLE_PESOS.test(pesos) ? Number(pesos) * CENTS_PER_PESO : 'invalid';
}

/** The filters a draft applies, or why its price range cannot be sent (UC-02: a minimum above the maximum). */
export function fromDraft({ minPesos, maxPesos, ...values }: Draft): ProductFilters | NonNullable<PriceProblem> {
  const min = toCents(minPesos);
  const max = toCents(maxPesos);
  if (min === 'invalid' || max === 'invalid') {
    return 'invalid';
  }
  if (min !== undefined && max !== undefined && min > max) {
    return 'range';
  }
  return {
    ...values,
    ...(min === undefined ? {} : { minPriceCents: min }),
    ...(max === undefined ? {} : { maxPriceCents: max }),
  };
}

/** The draft without its price range: what still can be counted and shown as chips while the range is wrong. */
export function withoutPrices({ sizes, colors, materials, seasons, audiences, inStock }: Draft): ProductFilters {
  return { sizes, colors, materials, seasons, audiences, inStock };
}
