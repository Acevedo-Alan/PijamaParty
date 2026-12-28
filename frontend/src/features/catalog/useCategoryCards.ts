import { useQuery, type QueryClient } from '@tanstack/react-query';
import { shopCategoriesQuery } from '../search/useShopCategories.ts';
import { fetchProductPage, type ListingImage, type ListingPage } from './catalogApi.ts';
import { NO_FILTERS } from './listingCriteria.ts';

export interface CategoryCardData {
  slug: string;
  name: string;
  /** Its published products, as many as its listing shows. */
  count: number;
  /** The first photo of its newest product with stock, or of its newest one when all are sold out; null without photos. */
  photo: ListingImage | null;
}

const FRESH_MS = 5 * 60 * 1000;
/** Categories asked for at once, at least, while the home page still lacks cards. */
const MIN_BATCH = 3;

function photoOf(page: ListingPage, soldOutToo = false): ListingImage | null {
  const items = page.status === 'listed' ? page.items : [];
  return items.find((item) => (soldOutToo || !item.soldOut) && item.image !== null)?.image ?? null;
}

/** A category's card, from the first page of its listing (UC-01); null when it is gone or has no published product. */
async function loadCard({ slug, name }: { slug: string; name: string }): Promise<CategoryCardData | null> {
  const page = await fetchProductPage(slug, { filters: NO_FILTERS, sort: 'NEWEST' }, 0);
  if (page.status !== 'listed' || page.total === 0) {
    return null;
  }
  let photo = photoOf(page);
  if (photo === null && page.hasMore) {
    // The whole first page is sold out: the newest one with stock may come after it.
    photo = photoOf(await fetchProductPage(slug, { filters: { ...NO_FILTERS, inStock: true }, sort: 'NEWEST' }, 0));
  }
  return { slug, name, count: page.total, photo: photo ?? photoOf(page, true) };
}

/**
 * The cards in the back office's order. With a limit, only the categories with a photo count, and no more of them are
 * asked for than it takes to fill it. One that cannot be loaded is left out; if none can, the whole query fails.
 */
async function loadCards(client: QueryClient, limit: number | undefined): Promise<CategoryCardData[]> {
  const categories = await client.query(shopCategoriesQuery);
  const cards: CategoryCardData[] = [];
  const wanted = limit ?? categories.length;
  let next = 0;
  let failed = 0;
  while (cards.length < wanted && next < categories.length) {
    const batch = categories.slice(next, next + Math.max(wanted - cards.length, MIN_BATCH));
    next += batch.length;
    const answers = await Promise.allSettled(
      batch.map((category) =>
        client.query({
          queryKey: ['catalog', 'category-card', category.slug],
          queryFn: () => loadCard(category),
          staleTime: FRESH_MS,
        }),
      ),
    );
    for (const answer of answers) {
      if (answer.status === 'rejected') {
        failed += 1;
      } else if (answer.value !== null && (limit === undefined || answer.value.photo !== null)) {
        cards.push(answer.value);
      }
    }
  }
  if (cards.length === 0 && failed > 0) {
    throw new Error('No category card could be loaded');
  }
  return cards.slice(0, wanted);
}

/** The cards of "Comprá por categoría" (UC-30, T-E7-153): the first `limit` ones with a photo, or every category. */
export function useCategoryCards({ limit, enabled = true }: { limit?: number; enabled?: boolean } = {}) {
  return useQuery({
    queryKey: ['catalog', 'category-cards', limit ?? 'all'],
    queryFn: ({ client }) => loadCards(client, limit),
    staleTime: FRESH_MS,
    enabled,
  });
}
