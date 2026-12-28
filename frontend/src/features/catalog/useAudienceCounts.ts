import { useQueries } from '@tanstack/react-query';
import type { RefObject } from 'react';
import { fetchProductPage } from './catalogApi.ts';
import { NO_FILTERS, type Audience } from './listingCriteria.ts';
import { useNearScreen } from './useNearScreen.ts';

/**
 * How many products the listing shows for each audience (T-E7-85): the `total` of its first page (D-11), the same
 * "N productos" the listing shows once the card is chosen. Asked for only once the cards come near the screen, never
 * in the first load (RNF-11). Undefined while loading or when it cannot be loaded.
 */
export function useAudienceCounts(
  audiences: readonly Audience[],
  section: RefObject<HTMLElement | null>,
): (number | undefined)[] {
  const near = useNearScreen(section);
  const results = useQueries({
    queries: audiences.map((audience) => ({
      queryKey: ['catalog', 'audience-count', audience] as const,
      queryFn: async ({ signal }: { signal: AbortSignal }) => {
        const page = await fetchProductPage(
          undefined,
          { filters: { ...NO_FILTERS, audiences: [audience] }, sort: 'NEWEST' },
          0,
          signal,
        );
        return page.status === 'listed' ? page.total : null;
      },
      enabled: near,
      staleTime: 5 * 60 * 1000,
    })),
  });
  return results.map((result) => (typeof result.data === 'number' ? result.data : undefined));
}
