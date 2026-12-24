import type { AdminProduct, AdminVariant } from './productsApi.ts';

/** The variants by color and then size, in the display order of the product (UC-06). */
export function inDisplayOrder(product: AdminProduct): AdminVariant[] {
  const rank = (values: string[], value: string) => values.indexOf(value);
  return product.variants.toSorted(
    (a, b) =>
      rank(product.colors, a.color) - rank(product.colors, b.color) ||
      rank(product.sizes, a.size) - rank(product.sizes, b.size),
  );
}
