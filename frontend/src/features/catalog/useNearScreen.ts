import { useEffect, useState, type RefObject } from 'react';

/** How close to the screen a section comes before what it shows is asked for. */
const NEAR_SCREEN = '300px 0px';

/**
 * True once the element has come within 300 px of the screen. Without IntersectionObserver it never is: what waits
 * for it is a nicety, not worth a request the visitor may never scroll to.
 */
export function useNearScreen(target: RefObject<HTMLElement | null>): boolean {
  const [near, setNear] = useState(false);

  useEffect(() => {
    const element = target.current;
    if (near || element === null || typeof IntersectionObserver === 'undefined') {
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: NEAR_SCREEN },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [near, target]);

  return near;
}
