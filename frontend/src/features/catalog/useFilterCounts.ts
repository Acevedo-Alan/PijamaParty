import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { fetchFilterCounts, type FilterCounts } from './catalogApi.ts';
import type { ProductFilters } from './listingCriteria.ts';

/** The counts are asked for once the visitor stops choosing for this long, not at each move of the slider. */
const SETTLE_MS = 250;

function useSettled<T>(value: T, key: string): T {
  const [settled, setSettled] = useState({ key, value });
  useEffect(() => {
    if (settled.key === key) {
      return undefined;
    }
    const timer = setTimeout(() => {
      setSettled({ key, value });
    }, SETTLE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [key, value, settled.key]);
  return settled.value;
}

/**
 * How many products each option would show with the panel's current choices (T-E7-128). The previous counts stay while
 * the new ones load; undefined before the first ones or if they cannot be loaded: then the panel works without them.
 */
export function useFilterCounts(
  category: string | undefined,
  text: string | undefined,
  filters: ProductFilters,
): FilterCounts | undefined {
  const settled = useSettled(filters, JSON.stringify(filters));
  const counts = useQuery({
    queryKey: ['catalog', 'filter-counts', category ?? null, text ?? null, settled],
    queryFn: ({ signal }) => fetchFilterCounts(category, text, settled, signal),
    placeholderData: keepPreviousData,
    retry: false,
  });
  return counts.isError ? undefined : counts.data;
}
