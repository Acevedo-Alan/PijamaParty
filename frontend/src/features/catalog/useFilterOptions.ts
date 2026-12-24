import { useQuery } from '@tanstack/react-query';
import { fetchFilterOptions } from './catalogApi.ts';
import type { Audience } from './listingCriteria.ts';

/** The options of the filters panel for the whole shop or one category (UC-02). */
export function useFilterOptions(category: string | undefined) {
  return useQuery({
    queryKey: ['catalog', 'filters', category ?? null],
    queryFn: ({ signal }) => fetchFilterOptions(category, signal),
  });
}

/**
 * Whether the shop has published products for an audience (T-E1-32), so no link leads to an empty listing. Until the
 * answer arrives, or when it cannot be loaded, every audience counts as having some.
 */
export function useHasProducts(): (audience: Audience) => boolean {
  const { data } = useFilterOptions(undefined);
  const audiences = data?.status === 'found' ? data.options.audiences : undefined;
  return (audience) => audiences?.includes(audience) ?? true;
}
