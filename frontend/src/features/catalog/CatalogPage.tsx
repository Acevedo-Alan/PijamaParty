import { useParams } from 'react-router';
import { es } from '../../i18n/es.ts';
import { NotFoundPage } from '../errors/NotFoundPage.tsx';
import { useShopCategories } from '../search/useShopCategories.ts';
import { PageMeta } from '../seo/PageMeta.tsx';
import { CatalogListing } from './CatalogListing.tsx';
import { withoutText } from './listingCriteria.ts';
import { useListingCriteria } from './useListingCriteria.ts';
import { useProductListing } from './useProductListing.ts';
import './catalog.css';

/**
 * One category at /categoria/:categorySlug (UC-01), filtered and sorted from the URL (UC-02). It shows only its
 * listing, without the home sections (UC-30). The tab title and the description carry the category's name once the
 * categories are loaded (T-E6-23). An unknown or inactive category is the store's 404 page (T-E7-117).
 */
export function CatalogPage() {
  const { categorySlug } = useParams();
  const [criteria] = useListingCriteria();
  const listing = useProductListing(categorySlug, withoutText(criteria));
  const title = es.catalog.categoryTitle;
  const category = useShopCategories().data?.find((candidate) => candidate.slug === categorySlug);

  // The listing's own answer, read from the same query: the server knows no active category with this address.
  if (listing.data?.pages[0]?.status === 'unknownCategory') {
    return <NotFoundPage />;
  }

  return (
    <main className="wrap catalog">
      <title>{`${category?.name ?? title} | ${es.store.name}`}</title>
      {category !== undefined && <PageMeta description={es.seo.categoryDescription(category.name)} />}
      <CatalogListing category={categorySlug} heading={<h1 className="section-title">{category?.name ?? title}</h1>} />
    </main>
  );
}
