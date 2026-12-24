import { useEffect, useState } from 'react';

/** Less than this is a finger settling, not a direction. */
const STEP = 8;

/** The bottom of the page, where the footer keeps the button's space free. */
const FOOT = 88;

/**
 * T-E7-113: whether the visitor is going down the page. It turns true on the way down and false on the way up, at the
 * top and at the end of the page, and goes back to false on another page (`path`).
 */
export function useScrollingDown(path: string): boolean {
  const [state, setState] = useState({ path, down: false });

  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const atEdge = y <= STEP || y + window.innerHeight >= document.documentElement.scrollHeight - FOOT;
      if (!atEdge && Math.abs(y - last) < STEP) {
        return;
      }
      const down = !atEdge && y > last;
      last = y;
      setState((current) => (current.path === path && current.down === down ? current : { path, down }));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
    };
  }, [path]);

  return state.path === path && state.down;
}
