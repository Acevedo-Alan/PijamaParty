import { searchText } from '../catalog/listingCriteria.ts';

/**
 * The last texts searched in this browser, newest first (T-E1-35). They stay in it: never sent to the server or to
 * analytics. Every read and write tolerates a browser that refuses its storage.
 */
const RECENT_KEY = 'pp-recent-searches';
/** How many searches the browser remembers. */
export const KEPT_SEARCHES = 5;

/** The browser's storage, or null where even reaching it fails (blocked site data). */
function browserStorage(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

/** Two texts are the same search whatever their capitals and accents. */
export function sameSearch(one: string, other: string): boolean {
  return one.localeCompare(other, 'es', { sensitivity: 'base' }) === 0;
}

export function readRecentSearches(): string[] {
  try {
    const parsed: unknown = JSON.parse(browserStorage()?.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(parsed)
      ? parsed.filter((text): text is string => typeof text === 'string' && text !== '').slice(0, KEPT_SEARCHES)
      : [];
  } catch {
    return [];
  }
}

function write(texts: string[]): string[] {
  const kept = texts.slice(0, KEPT_SEARCHES);
  try {
    if (kept.length === 0) {
      browserStorage()?.removeItem(RECENT_KEY);
    } else {
      browserStorage()?.setItem(RECENT_KEY, JSON.stringify(kept));
    }
  } catch {
    // Full or refused: the list is a convenience, the search works without it.
  }
  return kept;
}

/** A search made: its text goes first, once. */
export function rememberSearch(text: string): string[] {
  const kept = searchText(text);
  return kept === undefined
    ? readRecentSearches()
    : write([kept, ...readRecentSearches().filter((other) => !sameSearch(other, kept))]);
}

export function forgetSearch(text: string): string[] {
  return write(readRecentSearches().filter((other) => other !== text));
}

export function forgetAllSearches(): string[] {
  return write([]);
}
