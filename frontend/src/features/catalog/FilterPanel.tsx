import { useId, useRef, useState, type ReactNode } from 'react';
import { PanelDialog } from '../../components/motion/PanelDialog.tsx';
import { useMediaQuery } from '../../components/useMediaQuery.ts';
import { useVisibleViewport } from '../../components/useVisibleViewport.ts';
import { es } from '../../i18n/es.ts';
import { ActiveFilters } from './ActiveFilters.tsx';
import type { Audience } from './audience.ts';
import { FilterBar, type FilterGroup } from './FilterBar.tsx';
import { countFilters, type ListingCriteria, type ProductFilters, type ProductSort } from './listingCriteria.ts';
import { useFilterOptions } from './useFilterOptions.ts';
import { useFilterSheet } from './useFilterSheet.tsx';

/** From here the panel comes from the side; below, it rises from the bottom as a sheet (T-E7-128). */
const SIDE_PANEL_QUERY = '(min-width: 700px)';

interface FilterPanelProps {
  category: string | undefined;
  /** The audience whose page this is (T-E7-156): the panel counts within it and does not offer another. */
  audience?: Audience | undefined;
  criteria: ListingCriteria;
  /** The search page orders by relevance too (UC-26). */
  searching?: boolean;
  onApply: (filters: ProductFilters, sort?: ProductSort) => void;
  /** The only filter applied already names the listing (T-E7-108): no chip repeats it. */
  namedByHeading?: boolean;
  /** On a phone, what shares the bar with its one "Filtros (N)" button: the sort and the view (T-E7-141). */
  phoneControls?: ReactNode;
}

/**
 * The bar of filter buttons, the applied filters and the panel they open (UC-02). Each button opens the panel at its
 * group. A modal dialog keeps the focus inside, closes with Escape and hides the page from screen readers. The choices
 * apply with "Ver N resultados"; closing discards them.
 */
export function FilterPanel({
  category,
  audience,
  criteria,
  searching = false,
  onApply,
  namedByHeading = false,
  phoneControls,
}: FilterPanelProps) {
  const { filters } = criteria;
  const [openAt, setOpenAt] = useState<FilterGroup | 'all' | null>(null);
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const fromSide = useMediaQuery(SIDE_PANEL_QUERY);
  const options = useFilterOptions(category, audience);
  const { Sheet, load } = useFilterSheet();
  useVisibleViewport(dialog, openAt !== null);

  // An unknown or inactive category has nothing to filter; the grid shows its message.
  if (options.data?.status === 'unknownCategory') {
    return null;
  }

  function close() {
    setOpenAt(null);
  }

  function open(at: FilterGroup | 'all') {
    load();
    setOpenAt(at);
  }

  const applied = countFilters(filters);

  return (
    <>
      {phoneControls === undefined ? (
        <FilterBar
          options={options.data?.status === 'found' ? options.data.options : undefined}
          filters={filters}
          onApproach={load}
          onOpen={open}
        />
      ) : (
        <div className="listing-bar">
          <button
            type="button"
            className={applied === 0 ? 'filter-btn all' : 'filter-btn all active'}
            aria-haspopup="dialog"
            onPointerEnter={load}
            onFocus={load}
            onClick={() => {
              open('all');
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 7h9M19 7h1M4 17h1M11 17h9" />
              <circle cx="16" cy="7" r="2.6" />
              <circle cx="8" cy="17" r="2.6" />
            </svg>
            {es.filters.open(applied)}
          </button>
          {phoneControls}
        </div>
      )}
      <ActiveFilters filters={filters} onApply={onApply} hidden={namedByHeading} />
      <PanelDialog
        open={openAt !== null}
        ref={dialog}
        from={fromSide ? 'left' : 'bottom'}
        className="filters-panel"
        labelledBy={titleId}
        onDismiss={close}
      >
        {/* The name is there from the start, whatever is still loading. */}
        <h2 id={titleId} className="visually-hidden">
          {es.filters.title}
        </h2>
        {openAt !== null && Sheet === undefined && (
          <p className="filters-loading" role="status">
            {es.filters.loading}
          </p>
        )}
        {openAt !== null && Sheet !== undefined && (
          <Sheet
            dialog={dialog}
            openAt={openAt === 'all' ? null : openAt}
            category={category}
            audience={audience}
            criteria={criteria}
            searching={searching}
            options={options}
            onApply={(next, sort) => {
              onApply(next, sort);
              close();
            }}
            onClose={close}
          />
        )}
      </PanelDialog>
    </>
  );
}
