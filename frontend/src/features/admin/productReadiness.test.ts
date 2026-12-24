import { describe, expect, it } from 'vitest';
import { blockingGaps, gapsOf } from './productReadiness.ts';

describe('what a product lacks (UC-06, T-E1-30)', () => {
  it('given a product at each stage, when read, then its gaps come in the order it is loaded', () => {
    expect(gapsOf({ variantCount: 0, priced: false, inStock: false, photoCount: 0 })).toEqual([
      'variants',
      'price',
      'stock',
      'photos',
    ]);
    expect(gapsOf({ variantCount: 2, priced: true, inStock: false, photoCount: 1 })).toEqual(['stock']);
    expect(gapsOf({ variantCount: 2, priced: true, inStock: true, photoCount: 1 })).toEqual([]);
  });

  it('given the stock is not known, when read, then it is not called missing', () => {
    expect(gapsOf({ variantCount: 1, priced: true, inStock: null, photoCount: 1 })).toEqual([]);
  });

  it('given every gap, when publishing, then only the server\'s rule blocks: an active priced variant', () => {
    expect(blockingGaps(['variants', 'price', 'stock', 'photos'])).toEqual(['variants', 'price']);
    expect(blockingGaps(['stock', 'photos'])).toEqual([]);
  });
});
