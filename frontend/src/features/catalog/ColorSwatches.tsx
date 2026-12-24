import { es } from '../../i18n/es.ts';
import { colorTone, PRINT_TONE } from './colorTones.ts';
import { isSingleValue } from './displayText.ts';

/** D-04 on the card: at most 3 colors, then "+N", leaving the row's right end to the sizes. */
const CARD_SWATCHES = 3;

/**
 * The colors of a product as small circles (D-04). Screen readers hear one sentence with every color instead of the
 * circles. T-E7-71: a name the map does not know is a design ("Snoopy en su casita"), too long for the card's one
 * line: when any color is one, the product shows a single print circle and, with more than one color, "N diseños".
 */
export function ColorSwatches({ colors: stored }: { colors: readonly string[] }) {
  // T-E1-34: "Único" names no color.
  const colors = stored.filter((color) => !isSingleValue(color));
  if (colors.length === 0) {
    return null;
  }
  const tones = colors.map(colorTone);
  const designs = tones.some((tone) => tone === undefined);
  const shown = designs ? [] : colors.slice(0, CARD_SWATCHES);
  const more = colors.length - shown.length;

  // T-E7-88: one print ("Estampado" or a design's name) would be the generic print circle alone, which says nothing
  // the photo does not: only screen readers hear the color. A single plain color stays, as it may be the only one left.
  if (colors.length === 1 && (designs || tones[0] === PRINT_TONE)) {
    return (
      <p className="swatches-mini">
        <span className="visually-hidden">{es.catalog.colors(colors)}</span>
      </p>
    );
  }

  return (
    <p className="swatches-mini">
      <span className="visually-hidden">{es.catalog.colors(colors)}</span>
      {designs ? (
        <>
          <span
            className="dot outlined"
            style={{ background: PRINT_TONE.background }}
            aria-hidden="true"
            data-testid="swatch"
          />
          {colors.length > 1 && (
            <span className="swatch-count" aria-hidden="true">
              {es.catalog.designs(colors.length)}
            </span>
          )}
        </>
      ) : (
        shown.map((color, index) => {
          const tone = tones[index];
          return (
            tone !== undefined && (
              <span
                key={color}
                className={tone.outlined ? 'dot outlined' : 'dot'}
                style={{ background: tone.background }}
                aria-hidden="true"
                data-testid="swatch"
                title={color}
              />
            )
          );
        })
      )}
      {!designs && more > 0 && (
        <span className="dot-more" aria-hidden="true">
          +{more}
        </span>
      )}
    </p>
  );
}
