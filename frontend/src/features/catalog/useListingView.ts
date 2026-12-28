import { useState } from 'react';

export type ListingView = 'grid' | 'list';

const KEY = 'pijamaparty.catalog.view';

function keptView(): ListingView {
  try {
    return localStorage.getItem(KEY) === 'list' ? 'list' : 'grid';
  } catch {
    return 'grid';
  }
}

/**
 * Grid or list (changes to UC-01, T-E7-06): kept on the device for the next visits too (T-E7-141), never in the URL.
 * A browser that refuses to keep it starts every listing as a grid.
 */
export function useListingView(): [ListingView, (view: ListingView) => void] {
  const [view, setView] = useState(keptView);
  return [
    view,
    (next) => {
      setView(next);
      try {
        localStorage.setItem(KEY, next);
      } catch {
        // Storage blocked or full: the choice lasts until the page changes.
      }
    },
  ];
}
