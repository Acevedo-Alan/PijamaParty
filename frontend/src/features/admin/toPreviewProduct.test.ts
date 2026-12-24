import { describe, expect, it } from 'vitest';
import { adminProduct, category, photo, variant } from '../../test/adminApi.ts';
import { toPreviewCard, toPreviewDetail, type PreviewSource } from './toPreviewProduct.ts';
import { toProduct } from './productsApi.ts';

const product = toProduct(
  adminProduct({
    sizes: ['S', 'M', 'L'],
    colors: ['Rosa', 'Celeste'],
    variants: [
      variant('S', 'Rosa', 2_000_000),
      variant('M', 'Rosa', 2_500_000),
      variant('L', 'Rosa', 2_500_000, false),
      variant('S', 'Celeste'),
    ],
    images: [photo('a'), { ...photo('table'), sizeTable: true }, photo('b', 'Celeste')],
  }),
);

function source(changes: Partial<PreviewSource> = {}): PreviewSource {
  return {
    product,
    details: { ...product, name: 'PIJAMA luna' },
    priceOf: (stored) => stored.priceCents,
    stock: { 'v-S-Rosa': 4 },
    category: category('c-1', 'Pijamas') as PreviewSource['category'],
    sizeGuide: null,
    ...changes,
  };
}

describe('the product being edited as the store shows it (UC-50)', () => {
  it('given variants inactive or without a price, when previewed, then only the ones for sale appear', () => {
    const detail = toPreviewDetail(source(), 'Sin nombre');

    expect(detail.variants.map(({ size, available }) => [size, available])).toEqual([
      ['S', 4],
      ['M', 0],
    ]);
    expect(detail.sizes).toEqual(['S', 'M']);
    expect(detail.colors).toEqual(['Rosa']);
    expect(detail.fromPriceCents).toBe(2_000_000);
  });

  it('given a photo of a color that is not for sale, when previewed, then it is left out', () => {
    const { images } = toPreviewDetail(source(), 'Sin nombre');

    expect(images.map(({ sizeTable }) => sizeTable)).toEqual([false, true]);
  });

  it('given a price being typed, when previewed, then the page and the card use it', () => {
    const detail = toPreviewDetail(source({ priceOf: () => 1_999_900 }), 'Sin nombre');

    expect(detail.fromPriceCents).toBe(1_999_900);
    expect(toPreviewCard(detail)).toMatchObject({ fromPriceCents: 1_999_900, priceVaries: false });
  });

  it('given an empty name, when previewed, then a stand-in is shown', () => {
    expect(toPreviewDetail(source({ details: { ...product, name: '  ' } }), 'Sin nombre').name).toBe('Sin nombre');
  });

  it('given no stock at all, when its card is previewed, then it is sold out', () => {
    expect(toPreviewCard(toPreviewDetail(source({ stock: {} }), ''))).toMatchObject({ soldOut: true });
  });

  it('given nothing for sale, when its card is previewed, then there is none, as in the listing', () => {
    expect(toPreviewCard(toPreviewDetail(source({ priceOf: () => null }), ''))).toBeNull();
  });
});
