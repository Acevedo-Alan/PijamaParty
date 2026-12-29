import { describe, expect, it } from 'vitest';
import { formatMissing, formatMoney, formatPrice } from './formatMoney.ts';

const text = (amount: string) => amount.replace(/\s/g, ' ');

describe('prices of the shop (T-E7-159)', () => {
  it('given a price with cents, when the shop shows it, then it is rounded to the peso; what is charged keeps them', () => {
    expect(text(formatPrice(1_028_342))).toBe('$ 10.283');
    expect(text(formatPrice(1_439_679))).toBe('$ 14.397');
    expect(text(formatPrice(1_200_000))).toBe('$ 12.000');
    expect(text(formatMoney(1_028_342))).toBe('$ 10.283,42');
  });

  it('given a missing amount with cents, when shown, then it is rounded up', () => {
    expect(text(formatMissing(42))).toBe('$ 1');
    expect(text(formatMissing(300_000))).toBe('$ 3.000');
  });
});
