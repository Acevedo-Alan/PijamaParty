import type { ProductReadiness, ProductState, ProductSummary } from './productsApi.ts';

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

/** What the chips over the list let through (T-E8-55): the published or the hidden ones, and those at a stage. */
export interface ProductChips {
  state: ProductState | null;
  readiness: ProductReadiness | null;
}

export function through(products: readonly ProductSummary[], { state, readiness }: ProductChips): ProductSummary[] {
  return products.filter(
    (product) =>
      (state === null || product.published === (state === 'PUBLISHED')) && (readiness === null || isAt(product, readiness)),
  );
}

/** The products the chips let through, sorted; ties keep the server's order, newest first. */
export function listed(products: readonly ProductSummary[], chips: ProductChips, sort: ProductSort): ProductSummary[] {
  const shown = through(products, chips);
  switch (sort) {
    case 'newest':
      return shown;
    case 'name':
      return shown.sort((a, b) => NAMES.compare(a.name, b.name));
    case 'leastStock':
      return shown.sort((a, b) => a.availableUnits - b.availableUnits);
  }
}
