import { useQuery } from '@tanstack/react-query';
import { fetchCategoryCards, type CategoryCardData } from './catalogApi.ts';

const FRESH_MS = 5 * 60 * 1000;

/**
 * The cards of "Comprá por categoría" (UC-30, T-E7-153), in the back office's order: the first `limit` ones with a
 * photo, or every category. One request brings them all (T-E7-155), and the home page and /categorias share it.
 */
export function useCategoryCards({ limit, enabled = true }: { limit?: number; enabled?: boolean } = {}) {
  return useQuery({
    queryKey: ['catalog', 'category-cards'],
    queryFn: ({ signal }) => fetchCategoryCards(signal),
    staleTime: FRESH_MS,
    enabled,
    select: (cards: CategoryCardData[]) =>
      limit === undefined ? cards : cards.filter((card) => card.photo !== null).slice(0, limit),
  });
}
