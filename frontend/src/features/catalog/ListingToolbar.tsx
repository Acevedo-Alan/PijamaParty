import { useMediaQuery } from '../../components/useMediaQuery.ts';
import type { Audience } from './audience.ts';
import { FilterPanel } from './FilterPanel.tsx';
import type { ListingCriteria, ProductFilters, ProductSort } from './listingCriteria.ts';
import { ResultCount } from './ProductListing.tsx';
import { storeLinkLabel } from './storeLinks.ts';
import { SortSelect } from './SortSelect.tsx';
import { useProductListing } from './useProductListing.ts';
import type { ListingView } from './useListingView.ts';
import { ViewToggle } from './ViewToggle.tsx';

interface ListingToolbarProps {
  category: string | undefined;
  /** The audience whose page this is (T-E7-156). */
  audience?: Audience | undefined;
  /** What the visitor chose. */
  criteria: ListingCriteria;
  /** What the listing shows, when the page adds its own audience to the visitor's choices. */
  listed?: ListingCriteria;
  /** The search page offers relevance first (UC-26). */
  searching?: boolean;
  view: ListingView;
  /** The panel applies its order with its filters (T-E7-128); a removed chip keeps the order. */
  onFilters: (filters: ProductFilters, sort?: ProductSort) => void;
  onSort: (sort: ProductSort) => void;
  onView: (view: ListingView) => void;
}

/** Whether the listing has loaded with nothing in it: then there is nothing to order or lay out (T-E7-76). */
function useLoadedEmpty(category: string | undefined, criteria: ListingCriteria): boolean {
  const listing = useProductListing(category, criteria);
  return listing.isSuccess && listing.data.pages.every((page) => page.status !== 'listed' || page.items.length === 0);
}

/**
 * The filter bar, the applied filters, the count, the sort and the view toggle of a listing as one block (T-E7-76),
 * shared by the home page, a category page and the search page. From 860 px the buttons share their row with the
 * sort and the view, and the count leads the chips' row. Below (T-E7-141), "Filtros (N)", the sort and the view are one
 * short bar that stays on the screen, over the chips and the count, which scroll away.
 */
export function ListingToolbar({
  category,
  audience,
  criteria,
  listed = criteria,
  searching = false,
  view,
  onFilters,
  onSort,
  onView,
}: ListingToolbarProps) {
  const empty = useLoadedEmpty(category, listed);
  const phone = useMediaQuery('(max-width: 859px)');
  const controls = !empty && (
    <>
      <SortSelect searching={searching} value={criteria.sort} onChange={onSort} />
      <ViewToggle value={view} onChange={onView} />
    </>
  );
  return (
    <div className="listing-toolbar">
      <FilterPanel
        category={category}
        audience={audience}
        criteria={criteria}
        searching={searching}
        namedByHeading={!searching && category === undefined && storeLinkLabel(criteria.filters) !== undefined}
        onApply={onFilters}
        phoneControls={phone ? controls : undefined}
      />
      <ResultCount category={category} criteria={listed} />
      {!phone && controls}
    </div>
  );
}
