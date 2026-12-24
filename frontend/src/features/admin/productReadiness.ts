import type { AdminProduct } from './productsApi.ts';

/** What a product still lacks, in the order it is loaded (UC-06, T-E1-30). */
export type ProductGap = 'variants' | 'price' | 'stock' | 'photos';

/** The sections of a product's page, in order. */
export type ProductStep = 'details' | 'variants' | 'price' | 'photos' | 'publish';

export const PRODUCT_STEPS: readonly ProductStep[] = ['details', 'variants', 'price', 'photos', 'publish'];

/** Where each gap is filled. */
export const STEP_OF_GAP: Record<ProductGap, ProductStep> = {
  variants: 'variants',
  price: 'price',
  stock: 'price',
  photos: 'photos',
};

interface Preparation {
  variantCount: number;
  /** Whether an active variant has a price: the server's one rule to publish. */
  priced: boolean;
  /** Whether an active variant has available units; null while it is not known, which is no gap. */
  inStock: boolean | null;
  photoCount: number;
}

export function gapsOf({ variantCount, priced, inStock, photoCount }: Preparation): ProductGap[] {
  const gaps: ProductGap[] = [];
  if (variantCount === 0) {
    gaps.push('variants');
  }
  if (!priced) {
    gaps.push('price');
  }
  if (inStock === false) {
    gaps.push('stock');
  }
  if (photoCount === 0) {
    gaps.push('photos');
  }
  return gaps;
}

export function preparationOf(product: AdminProduct, inStock: boolean | null): Preparation {
  return {
    variantCount: product.variants.length,
    priced: product.variants.some((variant) => variant.active && variant.priceCents !== null),
    inStock,
    photoCount: product.images.filter((image) => !image.sizeTable).length,
  };
}

/** The gaps without which the server refuses to publish; stock and photos are only recommended. */
export function blockingGaps(gaps: readonly ProductGap[]): ProductGap[] {
  return gaps.filter((gap) => gap === 'variants' || gap === 'price');
}

export function sectionId(step: ProductStep): string {
  return `producto-${step}`;
}

const FOCUSABLE = 'input:not(:disabled), select:not(:disabled), button:not(:disabled), a[href]';

/**
 * Takes the reader to a section: scrolls to it, points it out for a moment and focuses the field its gap needs, or its
 * heading when nothing is missing. The scroll is smooth unless the device asks for less motion.
 */
export function goToStep(step: ProductStep, gap?: ProductGap): void {
  const section = document.getElementById(sectionId(step));
  if (section === null) {
    return;
  }
  const marked = gap === undefined ? null : section.querySelector<HTMLElement>(`[data-gap~="${gap}"]`);
  const field = marked?.matches(FOCUSABLE) === true ? marked : marked?.querySelector<HTMLElement>(FOCUSABLE);
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  (field === null || field === undefined ? section : (marked ?? section)).scrollIntoView({
    behavior: calm ? 'auto' : 'smooth',
    block: 'start',
  });
  (field ?? section.querySelector<HTMLElement>('h2'))?.focus({ preventScroll: true });
  section.classList.remove('step-pointed');
  // Read between both, so the animation starts again on a second visit.
  section.getBoundingClientRect();
  section.classList.add('step-pointed');
}
