import { useId, useState } from 'react';
import { es } from '../../i18n/es.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import type { FilterOptions } from './catalogApi.ts';
import type { Draft, PriceProblem } from './filterDraft.ts';
import { CENTS_PER_PESO } from './listingCriteria.ts';
import { onScale, PRICE_STEP, priceBars, type PriceCount, priceLimits } from './priceScale.ts';
import { PriceSlider } from './PriceSlider.tsx';

type Prices = Pick<Draft, 'minPesos' | 'maxPesos'>;

interface PriceFieldProps {
  name: string;
  label: string;
  /** The digits of the draft, or of the catalog's limit while the draft has none. */
  pesos: string;
  errorId: string | undefined;
  onType: (pesos: string) => void;
  onLeave: () => void;
}

/** "$ 6.000" at rest; its bare digits, all selected, while it is typed in. */
function PriceField({ name, label, pesos, errorId, onType, onLeave }: PriceFieldProps) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <label>
      <span>{label}</span>
      <input
        type="text"
        inputMode="numeric"
        name={name}
        autoComplete="off"
        value={typed ?? (pesos === '' ? '' : formatMoney(Number(pesos) * CENTS_PER_PESO))}
        aria-invalid={errorId !== undefined}
        aria-describedby={errorId}
        onFocus={(event) => {
          setTyped(pesos);
          const field = event.currentTarget;
          // Once React has put the digits in the field.
          requestAnimationFrame(() => {
            field.select();
          });
        }}
        onChange={(event) => {
          const digits = event.target.value.replace(/\D/g, '');
          setTyped(digits);
          onType(digits);
        }}
        onBlur={() => {
          setTyped(null);
          onLeave();
        }}
      />
    </label>
  );
}

interface PriceFilterProps {
  range: FilterOptions['priceRange'];
  /** The prices of what the other filters leave; undefined until they are known. */
  prices: readonly PriceCount[] | undefined;
  draft: Prices;
  problem: PriceProblem;
  onChange: (prices: Prices) => void;
  /** A field was left: its range can be checked now, not while it is half typed. */
  onCheck: () => void;
}

/**
 * The price range (UC-02, T-E7-128): the slider and two fields that always say the same. An end of the range at the
 * catalog's own limit does not filter.
 */
export function PriceFilter({ range, prices, draft, problem, onChange, onCheck }: PriceFilterProps) {
  const id = useId();
  const errorId = problem === null ? undefined : `${id}-error`;
  const limits = range === null ? null : priceLimits(range);
  const low = limits === null || draft.minPesos === '' ? limits?.low : onScale(Number(draft.minPesos), limits);
  const high = limits === null || draft.maxPesos === '' ? limits?.high : onScale(Number(draft.maxPesos), limits);
  const slides = limits !== null && limits.high - limits.low > PRICE_STEP && low !== undefined && high !== undefined;

  return (
    <>
      {slides && (
        <PriceSlider
          limits={limits}
          // A range typed between two steps, or crossed, still shows two handles apart.
          low={Math.min(low, limits.high - PRICE_STEP)}
          high={Math.max(high, Math.min(low, limits.high - PRICE_STEP) + PRICE_STEP)}
          bars={priceBars(prices ?? [], limits)}
          onChange={(nextLow, nextHigh) => {
            onChange({
              minPesos: nextLow <= limits.low ? '' : String(nextLow),
              maxPesos: nextHigh >= limits.high ? '' : String(nextHigh),
            });
          }}
        />
      )}
      <div className="price-fields">
        <PriceField
          name="minPrice"
          label={es.filters.minPrice}
          pesos={draft.minPesos === '' ? String(limits?.low ?? '') : draft.minPesos}
          errorId={errorId}
          onType={(minPesos) => {
            onChange({ minPesos: minPesos === String(limits?.low) ? '' : minPesos, maxPesos: draft.maxPesos });
          }}
          onLeave={onCheck}
        />
        <PriceField
          name="maxPrice"
          label={es.filters.maxPrice}
          pesos={draft.maxPesos === '' ? String(limits?.high ?? '') : draft.maxPesos}
          errorId={errorId}
          onType={(maxPesos) => {
            onChange({ minPesos: draft.minPesos, maxPesos: maxPesos === String(limits?.high) ? '' : maxPesos });
          }}
          onLeave={onCheck}
        />
      </div>
      {problem !== null && (
        <p id={errorId} className="filter-error" role="alert">
          {problem === 'range' ? es.filters.priceRangeError : es.filters.priceInvalid}
        </p>
      )}
    </>
  );
}
