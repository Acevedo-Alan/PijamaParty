import './FloralDivider.css';

const PETALS = [0, 72, 144, 216, 288];

/** One side of the drawing: a scroll with its curl, a tail, a leaf and two buds. The other side mirrors it. */
function Spray({ transform }: { transform?: string }) {
  return (
    <g transform={transform}>
      <path d="M80 15 C86 6 98 5 102 10.5 C104.5 15 100 19 96.5 16.5 C94.5 14.6 96.4 12 98.6 13" />
      <path d="M80 15 C88 23 99 24.5 109 20 C116 17 122 15 131 15" />
      <path d="M106 11 C109 5.5 116 4.5 120 7.5 C116.5 12 110.5 13 106 11 Z" />
      <circle cx="125" cy="10.5" r="1.1" />
      <circle cx="112" cy="24.5" r="0.9" />
    </g>
  );
}

/**
 * T-E7-119: the baroque divider between a product's photos and its card: a line with a flower between two scrolls,
 * across on a phone and upright on a computer. Drawn here in the text's color, after the store's filigree; decorative.
 * `across` keeps it lying down on a computer too, under a title (T-E7-125).
 */
export function FloralDivider({ across = false }: { across?: boolean }) {
  return (
    <div className={across ? 'floral-divider floral-divider-across' : 'floral-divider'} aria-hidden="true">
      <svg viewBox="0 0 132 30" focusable="false">
        <g fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
          <Spray />
          <Spray transform="matrix(-1 0 0 1 132 0)" />
          <g transform="translate(66 15)">
            {PETALS.map((turn) => (
              <path key={turn} d="M0 -3 C-5 -6 -4.5 -12 0 -12.5 C4.5 -12 5 -6 0 -3 Z" transform={`rotate(${String(turn)})`} />
            ))}
            <circle r="2.2" />
          </g>
        </g>
      </svg>
    </div>
  );
}
