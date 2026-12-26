import { lazy, type ComponentType } from 'react';
import type { SearchPanelProps } from './SearchPanel.tsx';

interface PanelModule {
  default: ComponentType<SearchPanelProps>;
}

let loading: Promise<PanelModule> | undefined;

/**
 * Downloads what is under the search field, once: when the visitor reaches for the search, not with the page, so the
 * first load stays as it was (RNF-11). If the download fails, the field works alone: Enter still opens the results.
 */
export function loadSearchPanel(): Promise<PanelModule> {
  loading ??= import('./SearchPanel.tsx')
    .then((module): PanelModule => ({ default: module.SearchPanel }))
    .catch((): PanelModule => ({ default: () => null }));
  return loading;
}

export const LazySearchPanel = lazy(loadSearchPanel);
