import { LazyChibi } from '../../components/chibi/LazyChibi.tsx';
import { es } from '../../i18n/es.ts';
import { PageMeta } from '../seo/PageMeta.tsx';
import { CategoryCards } from './CategoryCards.tsx';
import { useCategoryCards } from './useCategoryCards.ts';
import './catalog.css';

/** The cards whose place is kept while the categories load. */
const PLACEHOLDERS = 12;

/** Every category with published products at /categorias (UC-30, T-E7-153), on the home page's own grid. */
export function CategoriesPage() {
  const { data: cards, isError, refetch } = useCategoryCards();
  return (
    <main className="wrap catalog">
      <title>{`${es.categories.title} | ${es.store.name}`}</title>
      <PageMeta description={es.seo.categoriesDescription} />
      <h1 className="section-title">{es.categories.title}</h1>
      {isError ? (
        <div className="empty-state" role="alert">
          <p>{es.categories.loadError}</p>
          <button type="button" className="btn" onClick={() => void refetch()}>
            {es.catalog.retry}
          </button>
        </div>
      ) : cards?.length === 0 ? (
        <div className="empty-state">
          <LazyChibi mood="asleep" pose="cart" className="empty-state-chibi" />
          <p>{es.catalog.emptyShop}</p>
          <p className="empty-state-hint">{es.catalog.emptyShopHint}</p>
        </div>
      ) : (
        <CategoryCards cards={cards} placeholders={PLACEHOLDERS} />
      )}
    </main>
  );
}
