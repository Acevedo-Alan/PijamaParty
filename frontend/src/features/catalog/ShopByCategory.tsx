import { useId, useRef } from 'react';
import { Link } from 'react-router';
import { es } from '../../i18n/es.ts';
import { CategoryCards } from './CategoryCards.tsx';
import { CATEGORIES_PATH } from './categoriesPath.ts';
import { useCategoryCards } from './useCategoryCards.ts';
import { useNearScreen } from './useNearScreen.ts';

/** How many categories the home page features: the first ones of the back office's order; six on a small screen. */
export const FEATURED = 8;
/** With fewer cards than this the section says little: it is left out. */
const FEWEST = 4;

/**
 * "Comprá por categoría" on the home page (UC-30, T-E7-153). Its categories are asked for only once it comes near the
 * screen, never in the first load (RNF-11), and until then its cards' place is kept. With fewer than four cards there is no
 * section; when they cannot be loaded it says so and offers to try again (T-E7-155).
 */
export function ShopByCategory() {
  const titleId = useId();
  const section = useRef<HTMLElement>(null);
  const near = useNearScreen(section);
  const { data: cards, isError, refetch } = useCategoryCards({ limit: FEATURED, enabled: near });

  if (cards !== undefined && cards.length < FEWEST) {
    return null;
  }
  return (
    <section className="shop-by-category" aria-labelledby={titleId} ref={section}>
      <h2 className="section-title" id={titleId}>
        {es.home.categoriesTitle}
      </h2>
      {isError ? (
        <div className="empty-state" role="alert">
          <p>{es.categories.loadError}</p>
          <button type="button" className="btn" onClick={() => void refetch()}>
            {es.catalog.retry}
          </button>
        </div>
      ) : (
        <CategoryCards cards={cards} placeholders={FEATURED} featured />
      )}
      <p className="category-all">
        <Link className="btn-stitched" to={CATEGORIES_PATH}>
          <span>
            {es.home.allCategories}{' '}
            <span className="visually-hidden">{es.home.allCategoriesOf}</span>
          </span>
          <span className="btn-stitched-arrow" aria-hidden="true">
            →
          </span>
        </Link>
      </p>
    </section>
  );
}
