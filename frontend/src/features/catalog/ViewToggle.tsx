import { es } from '../../i18n/es.ts';
import { useMediaQuery } from '../../components/useMediaQuery.ts';
import type { ListingView } from './useListingView.ts';

interface ViewToggleProps {
  value: ListingView;
  onChange: (view: ListingView) => void;
}

const gridIcon = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="3" y="3" width="7" height="7" rx="1.5" />
    <rect x="14" y="3" width="7" height="7" rx="1.5" />
    <rect x="3" y="14" width="7" height="7" rx="1.5" />
    <rect x="14" y="14" width="7" height="7" rx="1.5" />
  </svg>
);

const listIcon = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M8 6h11M8 12h11M8 18h11" />
    <circle cx="4" cy="6" r="1" />
    <circle cx="4" cy="12" r="1" />
    <circle cx="4" cy="18" r="1" />
  </svg>
);

/**
 * The listing as a grid or a list. From 860 px, two buttons with the pressed one marked; on a phone (T-E7-108), one
 * round button that shows and names the view it switches to, so the row of the sort has room.
 */
export function ViewToggle({ value, onChange }: ViewToggleProps) {
  const phone = useMediaQuery('(max-width: 859px)');
  if (phone) {
    const next: ListingView = value === 'grid' ? 'list' : 'grid';
    return (
      <button
        type="button"
        className="view-switch"
        aria-label={next === 'list' ? es.catalog.listView : es.catalog.gridView}
        onClick={() => {
          onChange(next);
        }}
      >
        {next === 'list' ? listIcon : gridIcon}
      </button>
    );
  }
  return (
    <div className="view-toggle" role="group" aria-label={es.catalog.view}>
      <button
        type="button"
        aria-label={es.catalog.gridView}
        aria-pressed={value === 'grid'}
        onClick={() => {
          onChange('grid');
        }}
      >
        {gridIcon}
      </button>
      <button
        type="button"
        aria-label={es.catalog.listView}
        aria-pressed={value === 'list'}
        onClick={() => {
          onChange('list');
        }}
      >
        {listIcon}
      </button>
    </div>
  );
}
