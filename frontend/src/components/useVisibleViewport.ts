import { useEffect, type RefObject } from 'react';

/**
 * While `active`, tells the element how tall the page's visible part is and where it starts, as `--visible-height` and
 * `--visible-top`: a phone's keyboard shrinks only the visual viewport, so a full-screen dialog sized with `dvh` keeps
 * its last rows under it (T-E1-35). Without `visualViewport` the fallbacks of the styles hold.
 */
export function useVisibleViewport(element: RefObject<HTMLElement | null>, active: boolean) {
  useEffect(() => {
    const viewport = window.visualViewport;
    const target = element.current;
    if (!active || !viewport || target === null) {
      return undefined;
    }
    const measure = () => {
      target.style.setProperty('--visible-height', `${String(Math.round(viewport.height))}px`);
      target.style.setProperty('--visible-top', `${String(Math.round(viewport.offsetTop))}px`);
    };
    measure();
    viewport.addEventListener('resize', measure);
    viewport.addEventListener('scroll', measure);
    return () => {
      viewport.removeEventListener('resize', measure);
      viewport.removeEventListener('scroll', measure);
      target.style.removeProperty('--visible-height');
      target.style.removeProperty('--visible-top');
    };
  }, [element, active]);
}
