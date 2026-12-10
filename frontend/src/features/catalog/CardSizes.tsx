import { es } from '../../i18n/es.ts';
import type { SizeOffer } from './catalogApi.ts';
import { displaySize } from './displayText.ts';
import { sortBySize } from './sizeGroups.ts';

/** T-E7-35 on the card: at most 4 sizes, then "+N", so they keep to one line on a phone. */
const CARD_SIZES = 4;
/**
 * T-E7-71: and at most this many characters of sizes (the first one always shows), so "+N" fits a phone card's one
 * line: "S · M · L · XL" whole, "6 · 8 · 10 +3" rather than a cut "6 · 8 · 10 · 12 · …".
 */
const CARD_SIZE_CHARACTERS = 5;

/**
 * T-E7-100: past this many characters of sizes ("+N" included), the grid's plaque leaves out "Talle" to keep them
 * whole: on a 160 px card about 92 px are left between its fleurons, as much as "Talles 6 · 8 · 10".
 */
const LONG_SIZES_CHARACTERS = 4;

/** The first sizes that keep to both limits. */
function fitting(sizes: readonly string[]): string[] {
  const shown: string[] = [];
  let characters = 0;
  for (const size of sizes.slice(0, CARD_SIZES)) {
    characters += size.length;
    if (shown.length > 0 && characters > CARD_SIZE_CHARACTERS) {
      break;
    }
    shown.push(size);
  }
  return shown;
}

/**
 * The sizes of a product on its card, "Talles S · M · L" (T-E7-35). T-E7-98: only the sizes with stock, so a card
 * never shows a struck-through size and "Talle" or "Talles" follows how many are left; a product without stock shows
 * none ("Agotado" says it). Screen readers hear the same sizes as one sentence. In the body font with tabular figures
 * (T-E7-89).
 */
export function CardSizes({ sizes }: { sizes: readonly SizeOffer[] }) {
  const inStock = sortBySize(sizes, (offer) => offer.size)
    .filter((offer) => offer.inStock)
    .map((offer) => displaySize(offer.size));
  if (inStock.length === 0) {
    return null;
  }
  const shown = fitting(inStock);
  const more = inStock.length - shown.length;
  // T-E7-100: long sizes ("Infantil/Adulto") drop the visible "Talle" on the grid's plaque, so they are not cut.
  const long = shown.join('').length + (more > 0 ? `+${String(more)}`.length : 0) > LONG_SIZES_CHARACTERS;

  return (
    <p className="card-sizes" data-long={long ? '' : undefined}>
      <span className="visually-hidden">{es.catalog.sizes(inStock)}</span>
      <span className="card-sizes-label" aria-hidden="true">
        {inStock.length === 1 ? es.catalog.sizeLabel : es.catalog.sizesLabel}
      </span>
      {shown.map((size) => (
        <span key={size} aria-hidden="true">
          {size}
        </span>
      ))}
      {more > 0 && <span aria-hidden="true">+{more}</span>}
    </p>
  );
}
