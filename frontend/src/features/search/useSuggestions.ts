import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { searchText } from '../catalog/listingCriteria.ts';
import { fetchSuggestions, type Suggestion } from './searchApi.ts';

/** Suggestions wait this long after the last keystroke (E1 plan, UC-26). */
export const SUGGESTION_DELAY_MS = 250;
/** Shorter texts are not searched (UC-26). */
export const MIN_TEXT_LENGTH = 2;

/** What the search panel shows for the text typed: nothing to look for, looking, what was found, or that it failed. */
export type Suggestions =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  | { status: 'found'; text: string; items: Suggestion[] };

/** The text once it has stopped changing for {@link SUGGESTION_DELAY_MS}. */
function useSettled(text: string | undefined): string | undefined {
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSettled(text);
    }, SUGGESTION_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [text]);
  return settled;
}

/** True when the text is long enough to search: at least 2 characters once trimmed. */
export function isSearchable(text: string | undefined): text is string {
  return text !== undefined && Array.from(text).length >= MIN_TEXT_LENGTH;
}

/**
 * The products for what the visitor is typing. Nothing is asked under 2 characters; a new text cancels the request of
 * the one before, whose products stay until the new ones arrive.
 */
export function useSuggestions(typed: string): Suggestions {
  const text = searchText(typed);
  const settled = useSettled(text);
  const query = useQuery({
    queryKey: ['catalog', 'suggestions', settled ?? null],
    queryFn: async ({ signal }) => ({ text: settled ?? '', items: await fetchSuggestions(settled ?? '', signal) }),
    enabled: isSearchable(settled),
    retry: false,
    staleTime: 60_000,
    placeholderData: (previous) => previous,
  });
  if (!isSearchable(text)) {
    return { status: 'idle' };
  }
  if (query.isError && !query.isFetching && settled === text) {
    return {
      status: 'error',
      retry: () => {
        void query.refetch();
      },
    };
  }
  return query.data === undefined || (query.data.items.length === 0 && query.data.text !== text)
    ? { status: 'loading' }
    : { status: 'found', ...query.data };
}
