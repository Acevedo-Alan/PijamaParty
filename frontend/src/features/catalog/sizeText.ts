import { es } from '../../i18n/es.ts';
import { displaySize, isSingleValue } from './displayText.ts';

/** A size that spans whole audiences ("Infantil/Adulto"), so there is no other to choose; not "S/M" nor "3/4". */
const FITS_ALL = /^\p{L}{3,}\s*\/\s*\p{L}{3,}$/u;

/** `sizeText` in two parts, for a card that draws the size apart from its words (T-E7-141). */
export function sizeParts(size: string): { label: string; value: string | null } {
  if (isSingleValue(size)) {
    return { label: es.product.oneSize(null), value: null };
  }
  return FITS_ALL.test(size.trim())
    ? { label: es.product.oneSize(null), value: displaySize(size.trim()) }
    : { label: es.catalog.sizeLabel, value: displaySize(size) };
}

/**
 * T-E7-139: a size as the shopper reads it, the same in the product's label, its fixed bar, the cart and the checkout:
 * "Talle único", "Talle único · Chicos y grandes" or "Talle M". It reads the size alone, since a cart's item does not
 * know the other sizes of its product.
 */
export function sizeText(size: string): string {
  if (isSingleValue(size)) {
    return es.product.oneSize(null);
  }
  return FITS_ALL.test(size.trim()) ? es.product.oneSize(displaySize(size.trim())) : es.product.sizeNamed(displaySize(size));
}
