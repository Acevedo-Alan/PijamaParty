import { type CSSProperties, type PointerEvent, useRef } from 'react';
import { es } from '../../i18n/es.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import { CENTS_PER_PESO } from './listingCriteria.ts';
import { onScale, PRICE_PAGE, PRICE_STEP, type PriceLimits, spokenPesos } from './priceScale.ts';

interface PriceSliderProps {
  limits: PriceLimits;
  low: number;
  high: number;
  /** The products per bar, from the lowest price to the highest. */
  bars: readonly number[];
  onChange: (low: number, high: number) => void;
}

/** The handles' size in px (filters.css): closer than this, one covers the other. */
const HANDLE = 28;

/** Where each key takes a handle, from the arrows' step to the ends. */
const KEYS: Record<string, (value: number, limits: PriceLimits) => number> = {
  ArrowLeft: (value) => value - PRICE_STEP,
  ArrowDown: (value) => value - PRICE_STEP,
  ArrowRight: (value) => value + PRICE_STEP,
  ArrowUp: (value) => value + PRICE_STEP,
  PageDown: (value) => value - PRICE_PAGE,
  PageUp: (value) => value + PRICE_PAGE,
  Home: (_, limits) => limits.low,
  End: (_, limits) => limits.high,
};

/**
 * The price range as one track with two handles (T-E7-128): two native range fields over each other, so touch, mouse,
 * keyboard and screen readers work as the browser's. The handles never cross: each stops one step from the other.
 */
export function PriceSlider({ limits, low, high, bars, onChange }: PriceSliderProps) {
  const track = useRef<HTMLDivElement>(null);
  /** The press started where the handles cover each other: the way it is dragged says which one moves. */
  const pressedTogether = useRef(false);
  const share = (value: number) => (value - limits.low) / (limits.high - limits.low);
  const tallest = Math.max(1, ...bars);

  function moveLow(value: number) {
    onChange(Math.min(onScale(value, limits), high - PRICE_STEP), high);
  }

  function moveHigh(value: number) {
    onChange(low, Math.max(onScale(value, limits), low + PRICE_STEP));
  }

  function dragLow(value: number) {
    if (pressedTogether.current && value > high - PRICE_STEP) {
      moveHigh(value);
    } else {
      moveLow(value);
    }
  }

  function dragHigh(value: number) {
    if (pressedTogether.current && value < low + PRICE_STEP) {
      moveLow(value);
    } else {
      moveHigh(value);
    }
  }

  /** A press on the track, off the handles, brings the nearest one. */
  function pressTrack(event: PointerEvent<HTMLDivElement>) {
    // The panel's swipe to close would take a drag of a handle for its own.
    event.stopPropagation();
    if (track.current === null) {
      return;
    }
    const box = track.current.getBoundingClientRect();
    pressedTogether.current = (share(high) - share(low)) * box.width < HANDLE;
    if (event.target instanceof HTMLInputElement) {
      return;
    }
    const value = limits.low + ((event.clientX - box.left) / box.width) * (limits.high - limits.low);
    if (Math.abs(value - low) <= Math.abs(value - high)) {
      moveLow(value);
    } else {
      moveHigh(value);
    }
  }

  return (
    <div
      className="price-slider"
      // Both at the right end: the low handle is the only one that can still move, so it goes on top.
      data-low-on-top={share(low) > 0.5 ? '' : undefined}
      onPointerDown={pressTrack}
    >
      <div className="price-bars" aria-hidden="true">
        {bars.map((products, index) => {
          const from = index / bars.length;
          const inside = from + 1 / bars.length > share(low) && from < share(high);
          return (
            <span
              key={from}
              data-inside={inside ? '' : undefined}
              style={{ transform: `scaleY(${String(products === 0 ? 0 : Math.max(0.08, products / tallest))})` }}
            />
          );
        })}
      </div>
      <div
        ref={track}
        className="price-track"
        aria-hidden="true"
        style={{ '--from': share(low), '--to': share(high) } as CSSProperties}
      />
      <Handle
        name="minPriceSlider"
        label={es.filters.minPriceSlider}
        value={low}
        limits={limits}
        at={share(low)}
        onMove={moveLow}
        onDrag={dragLow}
      />
      <Handle
        name="maxPriceSlider"
        label={es.filters.maxPriceSlider}
        value={high}
        limits={limits}
        at={share(high)}
        onMove={moveHigh}
        onDrag={dragHigh}
      />
    </div>
  );
}

interface HandleProps {
  name: string;
  label: string;
  value: number;
  limits: PriceLimits;
  /** Where it stands on the track, from 0 to 1. */
  at: number;
  /** With the keyboard. */
  onMove: (value: number) => void;
  /** With the mouse, a finger or a screen reader. */
  onDrag: (value: number) => void;
}

function Handle({ name, label, value, limits, at, onMove, onDrag }: HandleProps) {
  return (
    <span className="price-handle" style={{ '--at': at } as CSSProperties}>
      <input
        type="range"
        name={name}
        aria-label={label}
        aria-valuetext={spokenPesos(value)}
        min={limits.low}
        max={limits.high}
        step={PRICE_STEP}
        value={value}
        onChange={(event) => {
          onDrag(Number(event.target.value));
        }}
        onKeyDown={(event) => {
          const target = KEYS[event.key];
          if (target !== undefined) {
            event.preventDefault();
            onMove(target(value, limits));
          }
        }}
      />
      <span className="price-bubble" aria-hidden="true">
        {formatMoney(value * CENTS_PER_PESO)}
      </span>
    </span>
  );
}
