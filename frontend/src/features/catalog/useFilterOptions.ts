import { useQuery } from '@tanstack/react-query';
import { fetchFilterOptions, type FilterOptionsAnswer } from './catalogApi.ts';
import type { Audience } from './audience.ts';

/** T-E7-156: the page of an audience does not offer to choose another. */
function withoutAudiences(answer: FilterOptionsAnswer): FilterOptionsAnswer {
  return answer.status === 'found' ? { ...answer, options: { ...answer.options, audiences: [] } } : answer;
}

function asAnswered(answer: FilterOptionsAnswer): FilterOptionsAnswer {
  return answer;
}

/** The options of the filters panel for the whole shop, one category or one audience's page (UC-02). */
export function useFilterOptions(category: string | undefined, audience?: Audience) {
  return useQuery({
    queryKey: ['catalog', 'filters', category ?? null],
    queryFn: ({ signal }) => fetchFilterOptions(category, signal),
    select: audience === undefined ? asAnswered : withoutAudiences,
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
