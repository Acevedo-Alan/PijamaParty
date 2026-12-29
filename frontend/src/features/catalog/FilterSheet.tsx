import { Fragment, type ReactNode, type RefObject, type SubmitEvent, useEffect, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { FloralDivider } from '../../components/FloralDivider.tsx';
import { es } from '../../i18n/es.ts';
import type { Audience } from './audience.ts';
import { ActiveFilters, priceLabel } from './ActiveFilters.tsx';
import type { FilterOptions } from './catalogApi.ts';
import { displaySize } from './displayText.ts';
import { chosen, FILTER_GROUPS, type FilterGroup } from './FilterBar.tsx';
import { ChoiceMark, Choices, type OptionCounts } from './FilterChoices.tsx';
import { type Draft, fromDraft, type PriceProblem, toDraft, withoutPrices } from './filterDraft.ts';
import {
  countFilters,
  type ListingCriteria,
  NO_FILTERS,
  type ProductFilters,
  type ProductSort,
} from './listingCriteria.ts';
import { PriceFilter } from './PriceFilter.tsx';
import { countInRange } from './priceScale.ts';
import { groupSizes } from './sizeGroups.ts';
import { sortsFor } from './SortSelect.tsx';
import { useDragDownToClose } from './useDragDownToClose.ts';
import { useFilterCounts } from './useFilterCounts.ts';
import type { useFilterOptions } from './useFilterOptions.ts';
import './filters.css';

type Section = FilterGroup | 'sort';

/** Which sections show their values; the others show only their header. */
interface Disclosure {
  expanded: ReadonlySet<Section>;
  onToggle: (section: Section) => void;
}

interface FilterSectionProps extends Disclosure {
  group: Section;
  legend: string;
  /** What is chosen in the group, beside its name: a collapsed group still says it. */
  summary: string | null;
  children: ReactNode;
}

/**
 * A group that opens and closes from its header (changes to UC-02), so a long catalog does not turn the panel into
 * one long list. The legend keeps naming the group's fields; the summary describes the header's button.
 */
function FilterSection({ group, legend, summary, expanded, onToggle, children }: FilterSectionProps) {
  const id = useId();
  const isExpanded = expanded.has(group);
  return (
    <fieldset className="filter-group" data-group={group}>
      <legend>
        <button
          type="button"
          className="filter-toggle"
          aria-expanded={isExpanded}
          aria-controls={`${id}-values`}
          aria-describedby={summary === null ? undefined : `${id}-summary`}
          onClick={() => {
            onToggle(group);
          }}
        >
          <svg className="filter-flower" viewBox="-14 -14 28 28" aria-hidden="true">
            {[0, 72, 144, 216, 288].map((turn) => (
              <path key={turn} d="M0 -3C-5 -6-4.5 -12 0 -12.5 4.5 -12 5 -6 0 -3Z" transform={`rotate(${String(turn)})`} />
            ))}
            <circle r="2.2" />
          </svg>
          <span>{legend}</span>
          {summary !== null && (
            <span id={`${id}-summary`} className="filter-summary" aria-hidden="true">
              {summary}
            </span>
          )}
        </button>
      </legend>
      <div id={`${id}-values`} className="filter-values" hidden={!isExpanded}>
        {children}
      </div>
    </fieldset>
  );
}

/** The options, then the chosen values no longer offered: a value from a shared link stays visible to uncheck it. */
function withChosen<T extends string>(options: readonly T[], selected: readonly T[]): T[] {
  return [...options, ...selected.filter((value) => !options.includes(value))];
}

interface CheckboxGroupProps<T extends string> extends Disclosure {
  group: FilterGroup;
  legend: string;
  options: readonly T[];
  selected: readonly T[];
  counts: OptionCounts;
  label?: (value: T) => string;
  swatches?: boolean;
  onChange: (selected: T[]) => void;
}

/** Several values of one filter combine with OR. */
function CheckboxGroup<T extends string>({
  group,
  legend,
  options,
  selected,
  counts,
  label = (value) => value,
  swatches = false,
  onChange,
  ...disclosure
}: CheckboxGroupProps<T>) {
  return (
    <FilterSection
      group={group}
      legend={legend}
      summary={selected.length === 0 ? null : es.filters.chosenSummary(selected.map(label))}
      {...disclosure}
    >
      <Choices
        name={group}
        values={withChosen(options, selected)}
        selected={selected}
        counts={counts}
        label={label}
        swatches={swatches}
        onChange={onChange}
      />
    </FilterSection>
  );
}

interface SizeGroupProps extends Disclosure {
  options: readonly string[];
  selected: readonly string[];
  counts: OptionCounts;
  onChange: (selected: string[]) => void;
}

/**
 * The sizes apart by kind, each in natural order, with a heading per kind only when there are several. Each kind is a
 * group named by its heading, so a screen reader says "Números" before "2, checkbox".
 */
function SizeGroup({ options, selected, counts, onChange, ...disclosure }: SizeGroupProps) {
  const id = useId();
  const groups = groupSizes(withChosen(options, selected));
  const choices = (sizes: readonly string[]) => (
    <Choices name="sizes" values={sizes} selected={selected} counts={counts} label={displaySize} onChange={onChange} />
  );
  return (
    <FilterSection
      group="sizes"
      legend={es.filters.size}
      summary={selected.length === 0 ? null : es.filters.chosenSummary(selected.map(displaySize))}
      {...disclosure}
    >
      {groups.length === 1
        ? choices(groups[0]?.sizes ?? [])
        : groups.map(({ kind, sizes }) => (
            <div key={kind} className="size-kind" role="group" aria-labelledby={`${id}-${kind}`}>
              <p id={`${id}-${kind}`} className="size-kind-name">
                {es.filters.sizeKinds[kind]}
              </p>
              {choices(sizes)}
            </div>
          ))}
    </FilterSection>
  );
}

interface SortGroupProps extends Disclosure {
  value: ProductSort;
  searching: boolean;
  onChange: (sort: ProductSort) => void;
}

/** The orders of the listing's own selector (T-E7-128), applied with the rest of the panel. */
function SortGroup({ value, searching, onChange, ...disclosure }: SortGroupProps) {
  return (
    <FilterSection group="sort" legend={es.sort.label} summary={es.sort[value]} {...disclosure}>
      <div className="chips">
        {sortsFor(searching).map((sort) => (
          <label key={sort} className="chip">
            <input
              type="radio"
              name="sort"
              value={sort}
              checked={sort === value}
              onChange={() => {
                onChange(sort);
              }}
            />
            <ChoiceMark />
            <span>{es.sort[sort]}</span>
          </label>
        ))}
      </div>
    </FilterSection>
  );
}

export interface FilterSheetProps {
  dialog: RefObject<HTMLDialogElement | null>;
  /** The group whose button opened the panel; null from the phone's one button (T-E7-141). */
  openAt: FilterGroup | null;
  category: string | undefined;
  /** The audience whose page this is: every count is within it. */
  audience?: Audience | undefined;
  criteria: ListingCriteria;
  searching: boolean;
  options: ReturnType<typeof useFilterOptions>;
  onApply: (filters: ProductFilters, sort: ProductSort) => void;
  onClose: () => void;
}

/** What the filters panel holds while it is open (UC-02, T-E7-128): its choices start from the applied ones. */
export function FilterSheet({
  dialog,
  openAt,
  category,
  audience,
  criteria,
  searching,
  options,
  onApply,
  onClose,
}: FilterSheetProps) {
  const { filters } = criteria;
  const [draft, setDraft] = useState(() => toDraft(filters));
  const [sort, setSort] = useState(criteria.sort);
  const [problem, setProblem] = useState<PriceProblem>(null);
  // The group of the pressed button opens, and so does every group with an applied value.
  const [expanded, setExpanded] = useState<ReadonlySet<Section>>(
    () => new Set([...(openAt === null ? [] : [openAt]), ...FILTER_GROUPS.filter((other) => chosen(other, filters) > 0)]),
  );
  /** The group to focus once the panel shows it: at once, or when the options arrive. */
  const focusGroup = useRef<FilterGroup | null>(openAt);
  const closeButton = useRef<HTMLButtonElement>(null);
  const drag = useDragDownToClose(dialog, onClose);

  const typed = fromDraft(draft);
  const drafted = typeof typed === 'string' ? withoutPrices(draft) : typed;
  const counts = useFilterCounts(
    category,
    criteria.text,
    audience === undefined ? drafted : { ...drafted, audiences: [audience] },
  );
  // The prices ignore the range, so the count follows the slider without asking the server again.
  const matches =
    counts === undefined ? undefined : countInRange(counts.prices, drafted.minPriceCents, drafted.maxPriceCents);

  // After the panel's showModal, which focuses its first button: the focus moves to the group's first field.
  useEffect(() => {
    const field =
      focusGroup.current === null
        ? null
        : dialog.current?.querySelector<HTMLElement>(`[data-group="${focusGroup.current}"] input`);
    if (field !== null && field !== undefined) {
      field.focus();
      // Not in jsdom.
      (field.closest('fieldset') as Partial<HTMLElement> | null)?.scrollIntoView?.({ block: 'nearest' });
      focusGroup.current = null;
    }
  }, [dialog, options.data]);

  function toggle(section: Section) {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (!next.delete(section)) {
        next.add(section);
      }
      return next;
    });
  }

  function change(next: Partial<Draft>) {
    setDraft((previous) => ({ ...previous, ...next }));
    setProblem(null);
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (typeof typed === 'string') {
      // Rendered first, so the price field is marked invalid and described by its error when it takes the focus.
      flushSync(() => {
        setProblem(typed);
        setExpanded((previous) => new Set([...previous, 'price' as const]));
      });
      event.currentTarget.querySelector<HTMLInputElement>('input[aria-invalid="true"]')?.focus();
      return;
    }
    onApply(typed, sort);
  }

  return (
    <form className="filters-form" noValidate onSubmit={submit}>
      <header className="filters-head" {...drag}>
        <span className="filters-grip" aria-hidden="true" />
        {/* The dialog's own heading, always there, already says it. */}
        <span className="filters-title" aria-hidden="true">
          {es.filters.title}
        </span>
        <button ref={closeButton} type="button" className="icon-btn" aria-label={es.filters.close} onClick={onClose}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </header>
      <div className="filters-body">
        {/* One row, always there: a chip that comes or goes never moves the options under the finger. */}
        <div className="filters-chosen">
          {countFilters(drafted) === 0 && <p>{es.filters.noneChosen}</p>}
          <ActiveFilters
            filters={drafted}
            label={es.filters.chosenInPanel}
            onApply={(next) => {
              change(toDraft(next));
            }}
            fallbackFocus={() => closeButton.current}
          />
        </div>
        {options.isPending && <p role="status">{es.filters.loading}</p>}
        {options.isError && (
          <div role="alert">
            <p>{es.filters.loadError}</p>
            <button type="button" className="link-btn" onClick={() => void options.refetch()}>
              {es.filters.retry}
            </button>
          </div>
        )}
        {options.data?.status === 'found' && (
          <>
            <label className="stock-switch">
              <span>
                {es.filters.inStockOnly}
                {counts !== undefined && <span className="chip-count"> ({counts.inStock})</span>}
              </span>
              <input
                type="checkbox"
                role="switch"
                name="inStock"
                checked={draft.inStock === true}
                onChange={(event) => {
                  change({ inStock: event.target.checked ? true : undefined });
                }}
              />
            </label>
            <FilterGroups
              options={options.data.options}
              draft={draft}
              counts={counts}
              problem={problem}
              onChange={change}
              onCheck={() => {
                setProblem(typeof typed === 'string' ? typed : null);
              }}
              expanded={expanded}
              onToggle={toggle}
            >
              <SortGroup value={sort} searching={searching} onChange={setSort} expanded={expanded} onToggle={toggle} />
            </FilterGroups>
          </>
        )}
      </div>
      <footer className="filters-foot">
        <FloralDivider />
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            change(toDraft(NO_FILTERS));
          }}
        >
          {es.filters.clear}
        </button>
        <button type="submit" className="btn">
          {matches === undefined ? es.filters.apply : es.filters.applyCount(matches)}
        </button>
        <p className="visually-hidden" role="status">
          {counts === undefined ? null : es.filters.resultCount(counts.total)}
        </p>
      </footer>
    </form>
  );
}

interface FilterGroupsProps extends Disclosure {
  options: FilterOptions;
  draft: Draft;
  counts: ReturnType<typeof useFilterCounts>;
  problem: PriceProblem;
  onChange: (next: Partial<Draft>) => void;
  onCheck: () => void;
  /** What follows the groups: the order. */
  children: ReactNode;
}

/** The groups in the bar's order (changes to UC-02), a flower line between them; one without options is left out. */
function FilterGroups({
  options,
  draft,
  counts,
  problem,
  onChange,
  onCheck,
  children,
  ...disclosure
}: FilterGroupsProps) {
  const typed = fromDraft(draft);
  const hasPrices = options.priceRange !== null || draft.minPesos !== '' || draft.maxPesos !== '';
  const has = (group: Exclude<FilterGroup, 'price'>) => options[group].length > 0 || draft[group].length > 0;
  if (!hasPrices && !FILTER_GROUPS.some((group) => group !== 'price' && has(group)) && countFilters(withoutPrices(draft)) === 0) {
    return <p>{es.filters.none}</p>;
  }
  const groups: Record<FilterGroup, ReactNode> = {
    audiences: has('audiences') && (
      <CheckboxGroup
        group="audiences"
        legend={es.filters.audience}
        options={options.audiences}
        selected={draft.audiences}
        counts={counts?.audiences}
        label={(audience) => es.audiences[audience]}
        onChange={(audiences) => {
          onChange({ audiences });
        }}
        {...disclosure}
      />
    ),
    sizes: has('sizes') && (
      <SizeGroup
        options={options.sizes}
        selected={draft.sizes}
        counts={counts?.sizes}
        onChange={(sizes) => {
          onChange({ sizes });
        }}
        {...disclosure}
      />
    ),
    colors: has('colors') && (
      <CheckboxGroup
        group="colors"
        legend={es.filters.color}
        options={options.colors}
        selected={draft.colors}
        counts={counts?.colors}
        swatches
        onChange={(colors) => {
          onChange({ colors });
        }}
        {...disclosure}
      />
    ),
    materials: has('materials') && (
      <CheckboxGroup
        group="materials"
        legend={es.filters.material}
        options={options.materials}
        selected={draft.materials}
        counts={counts?.materials}
        onChange={(materials) => {
          onChange({ materials });
        }}
        {...disclosure}
      />
    ),
    seasons: has('seasons') && (
      <CheckboxGroup
        group="seasons"
        legend={es.filters.season}
        options={options.seasons}
        selected={draft.seasons}
        counts={counts?.seasons}
        label={(season) => es.filters.seasons[season]}
        onChange={(seasons) => {
          onChange({ seasons });
        }}
        {...disclosure}
      />
    ),
    price: hasPrices && (
      <FilterSection
        group="price"
        legend={es.filters.price}
        summary={typeof typed === 'string' ? null : priceLabel(typed)}
        {...disclosure}
      >
        <PriceFilter
          range={options.priceRange}
          prices={counts?.prices}
          draft={draft}
          problem={problem}
          onChange={onChange}
          onCheck={onCheck}
        />
      </FilterSection>
    ),
  };
  return (
    <>
      {FILTER_GROUPS.filter((group) => groups[group] !== false).map((group) => (
        <Fragment key={group}>
          {groups[group]}
          <FloralDivider />
        </Fragment>
      ))}
      {children}
    </>
  );
}
