import { type ComponentType, useState } from 'react';
import { es } from '../../i18n/es.ts';
import type { FilterSheetProps } from './FilterSheet.tsx';

type Sheet = ComponentType<FilterSheetProps>;

let loading: Promise<Sheet> | undefined;

/** If the download fails, the panel says so; Escape or the dimmed page closes it. */
function loadFilterSheet(): Promise<Sheet> {
  loading ??= import('./FilterSheet.tsx')
    .then((module): Sheet => module.FilterSheet)
    .catch((): Sheet => () => <p role="alert">{es.filters.loadError}</p>);
  return loading;
}

/**
 * The inside of the filters panel, undefined until it is downloaded: when the visitor reaches for a filter button, not
 * with the page, so the first load stays as it was (RNF-11). Not `lazy`: React holds a Suspense fallback on screen for
 * 300 ms, longer than the download.
 */
export function useFilterSheet(): { Sheet: Sheet | undefined; load: () => void } {
  const [sheet, setSheet] = useState<Sheet>();
  return {
    Sheet: sheet,
    load: () => {
      void loadFilterSheet().then((loaded) => {
        setSheet(() => loaded);
      });
    },
  };
}
