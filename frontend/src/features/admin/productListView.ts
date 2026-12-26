import { PRODUCT_READINESS, type ProductReadiness, type ProductSummary } from './productsApi.ts';

/** T-E8-40: how the product list is sorted; the first is the default, as the server gives them. */
export const PRODUCT_SORTS = ['newest', 'name', 'leastStock'] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

/** Rows on the screen at a time. */
export const PRODUCTS_PER_PAGE = 50;

const NAMES = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

/** What is left to prepare, by the server's own definition (UC-06, T-E1-30); the gaps can overlap. */
export function isAt(product: ProductSummary, readiness: ProductReadiness): boolean {
  switch (readiness) {
    case 'NO_PRICE':
      return !product.priced;
    case 'NO_STOCK':
      return !product.inStock;
    case 'NO_PHOTOS':
      return product.photoCount === 0;
    case 'READY':
      return !product.published && product.priced && product.inStock && product.photoCount > 0;
  }
}

/** How many products are at each stage. */
export function countByReadiness(products: readonly ProductSummary[]): Record<ProductReadiness, number> {
  const counts: Record<ProductReadiness, number> = { NO_PRICE: 0, NO_STOCK: 0, NO_PHOTOS: 0, READY: 0 };
  for (const product of products) {
    for (const readiness of PRODUCT_READINESS) {
      if (isAt(product, readiness)) {
        counts[readiness] += 1;
      }
    }
  }
  return counts;
}

/** The products at a stage, sorted; ties keep the server's order, newest first. */
export function listed(
  products: readonly ProductSummary[],
  readiness: ProductReadiness | null,
  sort: ProductSort,
): ProductSummary[] {
  const shown = readiness === null ? [...products] : products.filter((product) => isAt(product, readiness));
  switch (sort) {
    case 'newest':
      return shown;
    case 'name':
      return shown.sort((a, b) => NAMES.compare(a.name, b.name));
    case 'leastStock':
      return shown.sort((a, b) => a.availableUnits - b.availableUnits);
  }
}
