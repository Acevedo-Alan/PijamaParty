import { useCallback } from 'react';

/** What stays free under a column that stays on screen, in px. */
const MARGIN = 16;

/**
 * T-E7-135: marks an element with `data-fits` while it fits whole on the screen under its own `top` (the header's
 * height, in the stylesheet), so the stylesheet keeps it in sight only then: a taller one would be cut. Measured again
 * when it or the window changes size. It writes the attribute itself: nothing of the page renders again.
 */
export function useFitsScreen() {
  return useCallback((element: HTMLElement | null) => {
    const view = element?.ownerDocument.defaultView;
    // jsdom has no ResizeObserver: then the element is never kept in sight.
    if (element === null || view === null || view === undefined || typeof ResizeObserver === 'undefined') {
      return undefined;
    }
    const measure = () => {
      const top = Number.parseFloat(view.getComputedStyle(element).top) || 0;
      element.toggleAttribute('data-fits', top + element.offsetHeight + MARGIN <= view.innerHeight);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    view.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      view.removeEventListener('resize', measure);
    };
  }, []);
}
