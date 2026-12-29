import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { es } from '../../i18n/es.ts';
import { ContactSection } from '../help/ContactSection.tsx';
import { BenefitsBar } from '../search/BenefitsBar.tsx';
import { PageMeta } from '../seo/PageMeta.tsx';
import { AudienceCards } from './AudienceCards.tsx';
import { CatalogListing } from './CatalogListing.tsx';
import { CharacterBanner, useBannerPlace } from './CharacterBanner.tsx';
import { HeroCarousel } from './HeroCarousel.tsx';
import { RecentlyViewed } from './RecentlyViewed.tsx';
import { ShopByCategory } from './ShopByCategory.tsx';
import { storeLinkLabel } from './storeLinks.ts';
import { useOpenedByReturning } from './useKeptPlace.ts';
import { toSearchParams, withoutText } from './listingCriteria.ts';
import { useListingCriteria } from './useListingCriteria.ts';
import './catalog.css';
import './home.css';

/** The navigation state of a link that opens the listing with a filter (UC-31): the home page goes to its listing. */
export const SHOW_LISTING = { showListing: true } as const;

function showsListing(state: unknown): boolean {
  return typeof state === 'object' && state !== null && 'showListing' in state && state.showListing === true;
}

/**
 * The home page at / (UC-30): the welcome carousel, the character banner (UC-32), "Elegí para quién", "Comprá por
 * categoría" (T-E7-153), the whole shop's listing (UC-01, UC-02) and "Contactanos" (D-09); the withdrawal link is in the footer (T-E7-20). Opened with filters or a sort in the URL, or from
 * a navigation link of the header (UC-31), it starts at the listing.
 */
export function HomePage() {
  const [urlCriteria] = useListingCriteria();
  const criteria = withoutText(urlCriteria);
  const listingHeading = useRef<HTMLHeadingElement>(null);
  // Decided once: the filters chosen later do not move the page nor change what loads first.
  const [startsAtListing] = useState(() => toSearchParams(criteria).toString() !== '');
  const placed = useBannerPlace();
  const location = useLocation();
  // T-E7-141: back from a product, the listing returns to the visitor's place, not to its heading.
  const returning = useOpenedByReturning();
  const [openedAs] = useState(location.key);
  const opensAtListing = useRef(startsAtListing && !returning);

  const showListing = useCallback(() => {
    const heading = listingHeading.current;
    heading?.scrollIntoView({ block: 'start' });
    heading?.focus({ preventScroll: true });
  }, []);

  // T-E6-32: what goes under the banner stays unseen until the banner has its place, and the page goes to its listing in
  // that same frame, so nothing moves under the visitor's eyes.
  useLayoutEffect(() => {
    if (!opensAtListing.current) {
      return;
    }
    listingHeading.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
    if (placed) {
      opensAtListing.current = false;
    }
  }, [placed]);

  // A navigation link keeps this page mounted when it is already open: each one goes to the listing again.
  useEffect(() => {
    if (placed && showsListing(location.state) && !(returning && location.key === openedAs)) {
      showListing();
    }
  }, [location, placed, showListing, returning, openedAs]);

  return (
    <main className={placed ? 'home' : 'home settling'}>
      <title>{`${es.catalog.allTitle} | ${es.store.name}`}</title>
      <PageMeta description={es.seo.homeDescription} />
      <HeroCarousel onDiscover={showListing} offScreen={startsAtListing} />
      <CharacterBanner />
      <div className="wrap home-sections">
        <AudienceCards sort={criteria.sort} />
        <ShopByCategory />
      </div>
      <section className="wrap catalog" aria-labelledby="todos-los-productos">
        <CatalogListing
          photosBelowFold={!startsAtListing}
          heading={
            <>
              <h2 className="section-title listing-heading" id="todos-los-productos" ref={listingHeading} tabIndex={-1}>
                {/* T-E7-76: a header link's filter names the listing ("Adultos"); any other keeps the whole shop's. */}
                {storeLinkLabel(criteria.filters) ?? es.catalog.allTitle}
              </h2>
              <p className="section-sub">{es.home.listingText}</p>
            </>
          }
        />
      </section>
      {/* T-E7-75: a fine line where the catalog ends; then trust first and the contact last, before the footer. */}
      <div className="wrap" aria-hidden="true">
        <hr className="home-divider" />
      </div>
      <BenefitsBar />
      <ContactSection />
      {/* T-E7-159: the shop first; what the visitor already saw, last. */}
      <RecentlyViewed className="wrap" />
    </main>
  );
}
