import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import type { Audience } from './audience.ts';
import { countFilters, NO_FILTERS, withoutText } from './listingCriteria.ts';
import { ListingToolbar } from './ListingToolbar.tsx';
import { ProductListing } from './ProductListing.tsx';
import { useListingCriteria } from './useListingCriteria.ts';
import { useListingView } from './useListingView.ts';
import './catalog.css';

interface CatalogListingProps {
  /** The whole shop when absent. */
  category?: string | undefined;
  /** The page lists one audience (T-E7-156): it is not a filter the visitor chose, so none of the controls shows it. */
  audience?: Audience | undefined;
  /** The listing's title: the page's h1 for a category, a section heading on the home page. */
  heading: ReactNode;
  /** On the home page the grid starts below the first screen: none of its photos load first (RNF-11). */
  photosBelowFold?: boolean;
}

/**
 * The listing of UC-01 with the filters and sort of UC-02, read from and written to the URL, and the grid or list
 * view of the visit. The home page, a category page and an audience's page share it (UC-30, T-E7-156).
 */
export function CatalogListing({ category, audience, heading, photosBelowFold = false }: CatalogListingProps) {
  const [urlCriteria, setCriteria] = useListingCriteria();
  const navigate = useNavigate();
  const typed = withoutText(urlCriteria);
  const criteria = audience === undefined ? typed : { ...typed, filters: { ...typed.filters, audiences: [] } };
  const listed = audience === undefined ? criteria : { ...criteria, filters: { ...criteria.filters, audiences: [audience] } };
  const [view, setView] = useListingView();

  return (
    <>
      {heading}
      <ListingToolbar
        category={category}
        audience={audience}
        criteria={criteria}
        listed={listed}
        view={view}
        onFilters={(filters, sort = criteria.sort) => {
          setCriteria({ ...criteria, filters, sort });
        }}
        onSort={(sort) => {
          setCriteria({ ...criteria, sort });
        }}
        onView={setView}
      />
      <ProductListing
        category={category}
        criteria={listed}
        photosBelowFold={photosBelowFold}
        view={view}
        onClearFilters={() => {
          // An audience without products: "Ver todos los productos" leaves its page.
          if (audience !== undefined && countFilters(criteria.filters) === 0) {
            void navigate('/');
            return;
          }
          setCriteria({ filters: NO_FILTERS, sort: criteria.sort });
        }}
      />
    </>
  );
}
