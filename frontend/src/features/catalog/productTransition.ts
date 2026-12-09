/**
 * T-E7-90: the view transition from a listing's card to its product page. The card's photo and the page's main photo
 * share this name, each only while the store goes to that product, so a page never holds it twice. The motion itself
 * is in productDetail.css.
 */
export const PRODUCT_PHOTO_TRANSITION = 'product-photo';

/** A product's page. */
export function productPath(slug: string): string {
  return `/producto/${encodeURIComponent(slug)}`;
}
