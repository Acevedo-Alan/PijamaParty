import type { DetailImage, DetailVariant, ProductDetail } from './productDetailApi.ts';

/**
 * The size and color the visitor picked on the detail page (UC-03); null until picked. These helpers only read the
 * variants the server sent: prices and stock are never computed here.
 */
export interface Selection {
  size: string | null;
  color: string | null;
}

export function findVariant(variants: DetailVariant[], { size, color }: Selection): DetailVariant | undefined {
  return variants.find((variant) => variant.size === size && variant.color === color);
}

function matches(variant: DetailVariant, { size, color }: Selection): boolean {
  return (size === null || variant.size === size) && (color === null || variant.color === color);
}

/** Whether some variant of the size, in the picked color if there is one, has available stock. */
export function isSizeAvailable(variants: DetailVariant[], size: string, color: string | null): boolean {
  return variants.some((variant) => matches(variant, { size, color }) && variant.available > 0);
}

/** Whether no variant of the color, in the picked size if there is one, has available stock. */
export function isColorSoldOut(variants: DetailVariant[], color: string, size: string | null): boolean {
  return !variants.some((variant) => matches(variant, { size, color }) && variant.available > 0);
}

/** Whether some variant that matches the picks so far has available stock: false for a sold-out color (T-E7-36). */
export function hasStockFor(variants: DetailVariant[], selection: Selection): boolean {
  return variants.some((variant) => matches(variant, selection) && variant.available > 0);
}

/**
 * A group with a single option starts picked, so a one-size or one-color product needs one choice less; so does the
 * only size with stock among several (T-E7-74). A size without stock is never picked for the visitor.
 */
export function initialSelection({ sizes, colors, variants }: ProductDetail): Selection {
  const color = colors.length === 1 ? (colors[0] ?? null) : null;
  const withStock = sizes.filter((size) => isSizeAvailable(variants, size, color));
  const size = withStock.length === 1 ? (withStock[0] ?? null) : null;
  return { size, color };
}

/** T-E7-126: up to this many units left, the stock note says they are the last ones. */
export const LOW_STOCK_UNITS = 3;

/**
 * A new color keeps the picked size while that combination has stock; otherwise the size has to be picked again. The
 * only size of a product is not a pick (T-E7-126), so it comes back by itself with a color that has it.
 */
export function pickColor(variants: DetailVariant[], { size }: Selection, color: string): Selection {
  const sizes = new Set(variants.map((variant) => variant.size));
  const [onlySize] = sizes.size === 1 ? sizes : [];
  const wanted = onlySize ?? size;
  return { color, size: wanted !== null && isSizeAvailable(variants, wanted, color) ? wanted : null };
}

/**
 * The price to show: the picked variant's own price, or the lowest price among the variants that still match the
 * picks, marked as "from" when they differ.
 */
export function shownPrice(variants: DetailVariant[], selection: Selection): { cents: number; from: boolean } | null {
  const prices = variants.filter((variant) => matches(variant, selection)).map((variant) => variant.priceCents);
  if (prices.length === 0) {
    return null;
  }
  const lowest = Math.min(...prices);
  return { cents: lowest, from: prices.some((price) => price !== lowest) };
}

/** The photos that show the product: all but its size tables (T-E1-33). */
export function productPhotos(images: DetailImage[]): DetailImage[] {
  return images.filter((image) => !image.sizeTable);
}

/**
 * The gallery with the photos of the picked color first; the rest keep their position. The size tables come last, and
 * are left out when there is no photo of the product before them (T-E1-33).
 */
export function galleryFor(images: DetailImage[], color: string | null): DetailImage[] {
  const photos = productPhotos(images);
  if (photos.length === 0) {
    return [];
  }
  return [
    ...photos.filter((image) => color !== null && image.color === color),
    ...photos.filter((image) => color === null || image.color !== color),
    ...images.filter((image) => image.sizeTable),
  ];
}
