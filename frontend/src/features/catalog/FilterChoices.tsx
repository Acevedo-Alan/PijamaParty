import { type ReactNode, useId } from 'react';
import { es } from '../../i18n/es.ts';
import { colorTone } from './colorTones.ts';

/** How many products each option would show; undefined while it is not known. */
export type OptionCounts = ReadonlyMap<string, number> | undefined;

interface ChoicesProps<T extends string> {
  /** The filter's name, as the checkboxes' form name. */
  name: string;
  values: readonly T[];
  selected: readonly T[];
  counts: OptionCounts;
  label: (value: T) => string;
  onChange: (selected: T[]) => void;
  /** Colors the store knows show their circle beside the name (D-04). */
  swatches?: boolean;
}

/**
 * The options of a group. An option without products cannot be chosen, but stays in its place, dimmed; one that is
 * already chosen can always be taken off (T-E7-128).
 */
export function Choices<T extends string>({
  name,
  values,
  selected,
  counts,
  label,
  onChange,
  swatches = false,
}: ChoicesProps<T>) {
  const id = useId();
  return (
    <div className="chips">
      {values.map((value, index) => {
        const checked = selected.includes(value);
        const count = counts === undefined ? undefined : (counts.get(value) ?? 0);
        const unavailable = count === 0 && !checked;
        const tone = swatches ? colorTone(value) : undefined;
        const countId = `${id}-${String(index)}`;
        return (
          <label key={value} className="chip" data-unavailable={unavailable ? '' : undefined}>
            <input
              type="checkbox"
              name={name}
              value={value}
              checked={checked}
              aria-disabled={unavailable || undefined}
              aria-describedby={count === undefined ? undefined : countId}
              onChange={(event) => {
                if (!unavailable) {
                  onChange(event.target.checked ? [...selected, value] : selected.filter((other) => other !== value));
                }
              }}
            />
            <ChoiceMark />
            {tone !== undefined && (
              <span
                className={tone.outlined ? 'dot outlined' : 'dot'}
                style={{ background: tone.background }}
                aria-hidden="true"
                data-testid="filter-swatch"
              />
            )}
            <span>{label(value)}</span>
            {count !== undefined && (
              <>
                <span className="chip-count" aria-hidden="true">
                  ({count})
                </span>
                <span id={countId} hidden>
                  {es.catalog.productCount(count)}
                </span>
              </>
            )}
          </label>
        );
      })}
    </div>
  );
}

/** The check of a chosen option, so it does not say it by color alone. */
export function ChoiceMark(): ReactNode {
  return (
    <svg className="chip-check" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}
