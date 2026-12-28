import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { Category } from './categoriesApi.ts';
import { fetchAllProductSummaries } from './productsApi.ts';
import { fetchSizeGuide } from './sizeGuideApi.ts';

export interface CategoryProducts {
  /** Published or not: any of them keeps the category from being deleted (UC-05). */
  count: number;
  /** The cover of its newest published product that has one, or of its newest product; null without photos. */
  coverUrl: string | null;
}

/**
 * T-E8-45: how many products each category has, and a cover for its row, grouped from the back office's own product
 * list, which already carries both: one request per 50 products and none per category.
 */
export function useCategoryProducts() {
  return useQuery({
    queryKey: ['admin', 'category-products'],
    queryFn: async ({ signal }) => {
      const byCategory = new Map<string, CategoryProducts & { published: boolean }>();
      for (const { categoryId, coverUrl, published } of await fetchAllProductSummaries(signal)) {
        const known = byCategory.get(categoryId) ?? { count: 0, coverUrl: null, published: false };
        const better = coverUrl !== null && (known.coverUrl === null || (published && !known.published));
        byCategory.set(categoryId, {
          count: known.count + 1,
          coverUrl: better ? coverUrl : known.coverUrl,
          published: better ? published : known.published,
        });
      }
      return byCategory;
    },
  });
}

/** Guides read at once: the list may have 30 categories, and the server's pool is small. */
const AT_ONCE = 4;

/** Which categories have a size guide. There is no read for all of them, so it is one per category, four at a time. */
export function useCategoryGuides(categories: readonly Category[] | undefined) {
  const ids = (categories ?? []).map((category) => category.id).sort();
  return useQuery({
    queryKey: ['admin', 'category-guides', ids],
    queryFn: async ({ signal }) => {
      const guides = new Map<string, boolean>();
      for (let next = 0; next < ids.length; next += AT_ONCE) {
        await Promise.all(
          ids.slice(next, next + AT_ONCE).map(async (id) => {
            const answer = await fetchSizeGuide(id, signal);
            guides.set(id, answer.status === 'found' && answer.category.guide !== null);
          }),
        );
      }
      return guides;
    },
    enabled: ids.length > 0,
    // A new category does not blank the others while its guide is read.
    placeholderData: keepPreviousData,
  });
}
