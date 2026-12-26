import { describe, expect, it } from 'vitest';
import { countInRange, onScale, priceBars, priceLimits, spokenPesos } from './priceScale.ts';

describe('the price scale of the filters (T-E7-128)', () => {
  it('given the lowest and highest price of the catalog, when the limits are taken, then they go out to the nearest 500', () => {
    expect(priceLimits({ minCents: 339_353, maxCents: 4_200_000 })).toEqual({ low: 3000, high: 42_000 });
    expect(priceLimits({ minCents: 1_200_000, maxCents: 3_450_050 })).toEqual({ low: 12_000, high: 35_000 });
  });

  it('given any amount, when it goes on the scale, then it is on a step and inside the limits', () => {
    const limits = { low: 3000, high: 42_000 };
    expect(onScale(6240, limits)).toBe(6000);
    expect(onScale(6250, limits)).toBe(6500);
    expect(onScale(100, limits)).toBe(3000);
    expect(onScale(99_000, limits)).toBe(42_000);
  });

  it('given an amount, when it is said aloud, then it reads as people say it', () => {
    expect(spokenPesos(6000)).toBe('6 mil pesos');
    expect(spokenPesos(6500)).toBe('6 mil 500 pesos');
    expect(spokenPesos(1000)).toBe('mil pesos');
    expect(spokenPesos(500)).toBe('500 pesos');
    expect(spokenPesos(0)).toBe('0 pesos');
  });

  it('given prices, when a range is counted, then both ends are included', () => {
    const prices = [
      { cents: 1000, products: 2 },
      { cents: 2000, products: 3 },
      { cents: 3000, products: 4 },
    ];
    expect(countInRange(prices)).toBe(9);
    expect(countInRange(prices, 2000)).toBe(7);
    expect(countInRange(prices, 1000, 2000)).toBe(5);
    expect(countInRange(prices, 5000)).toBe(0);
  });

  it('given prices, when the bars are drawn, then every product is in one, the limits included', () => {
    const bars = priceBars(
      [
        { cents: 300_000, products: 2 },
        { cents: 4_200_000, products: 1 },
      ],
      { low: 3000, high: 42_000 },
    );
    expect(bars).toHaveLength(24);
    expect(bars[0]).toBe(2);
    expect(bars.at(-1)).toBe(1);
  });
});
