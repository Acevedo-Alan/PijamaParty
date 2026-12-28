import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { NavigationType, useLocation, useNavigationType } from 'react-router';

const KEY = 'pijamaparty.catalog.places';
/** The visits of this tab's history whose place is kept, the last ones. */
const KEPT = 20;
/** The page may still be growing when the visitor returns: after this long the place is given up. */
const PATIENCE_MS = 3000;

interface Place {
  /** The entry of the history, with its address: the first entry of every load has the same key. */
  id: string;
  /** How far the top of the products was above the top of the screen, in px, so what loads over them does not count. */
  above: number;
  /** The pages of products loaded with "Ver más". */
  pages: number;
}

function keptPlaces(): Place[] {
  try {
    const kept: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? '[]');
    return Array.isArray(kept) ? (kept as Place[]) : [];
  } catch {
    return [];
  }
}

function keep(place: Place) {
  try {
    const others = keptPlaces().filter((other) => other.id !== place.id);
    sessionStorage.setItem(KEY, JSON.stringify([...others, place].slice(-KEPT)));
  } catch {
    // Storage blocked or full: the browser's own memory of the scroll is left.
  }
}

/** How far the top of an element is from the top of the screen, whatever the animation it is entering with. */
function topOnScreen(element: HTMLElement): number {
  let top = -window.scrollY;
  for (let part: Element | null = element; part instanceof HTMLElement; part = part.offsetParent) {
    top += part.offsetTop;
  }
  return Math.round(top);
}

/** Where the visitor was in this entry of the history, when they come back to it; undefined on any other arrival. */
function useReturnPlace(): { id: string; place: Place | undefined } {
  const { key, pathname, search } = useLocation();
  const type = useNavigationType();
  const id = `${key} ${pathname}${search}`;
  return { id, place: type === NavigationType.Pop ? keptPlaces().find((place) => place.id === id) : undefined };
}

/** Whether the page opened by going back to a listing whose place is kept, so nothing else should move it (T-E7-141). */
export function useOpenedByReturning(): boolean {
  const { place } = useReturnPlace();
  const [returning] = useState(place !== undefined);
  return returning;
}

interface LoadedPages {
  loaded: number;
  /** A next page can be asked for: there is one, and none is on its way nor just failed. */
  canLoadMore: boolean;
  loadingMore: boolean;
  loadMore: () => void;
}

/**
 * T-E7-141: back from a product, the listing shows the pages it had loaded and the place where the visitor was. The
 * filters and the sort are in the address and the view on the device. The browser alone lands elsewhere: it scrolls
 * before the listing is on the page, and after a reload "Ver más" starts over.
 */
export function useKeptPlace(list: RefObject<HTMLElement | null>, { loaded, canLoadMore, loadingMore, loadMore }: LoadedPages) {
  const { id, place } = useReturnPlace();
  const { key } = useLocation();
  const pending = useRef<Place | undefined>(undefined);
  const pages = useRef(loaded);

  useLayoutEffect(() => {
    pages.current = loaded;
  }, [loaded]);

  useLayoutEffect(() => {
    pending.current = place;
    let above: number | undefined;
    let frame = 0;
    const measure = () => {
      frame = 0;
      // Going back, the browser scrolls for the other entry while this one is still on the page.
      const shown = (history.state as { key?: string } | null)?.key;
      if (list.current !== null && (shown === undefined || shown === key)) {
        above = -topOnScreen(list.current);
      }
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(measure);
    };
    const save = () => {
      if (above !== undefined && pending.current === undefined) {
        keep({ id, above, pages: pages.current });
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pagehide', save);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pagehide', save);
      save();
    };
    // Once per entry of the history: `place` and `key` come with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useLayoutEffect(() => {
    const target = pending.current;
    if (target === undefined || loaded === 0 || loadingMore) {
      return undefined;
    }
    if (loaded < target.pages && canLoadMore) {
      loadMore();
      return undefined;
    }
    const settle = () => {
      pending.current = undefined;
      observer?.disconnect();
      clearTimeout(patience);
      for (const gesture of GESTURES) {
        window.removeEventListener(gesture, settle);
      }
    };
    const go = () => {
      const shown = list.current;
      if (shown === null) {
        return;
      }
      window.scrollBy({ top: topOnScreen(shown) + target.above, left: 0, behavior: 'instant' });
      if (Math.abs(topOnScreen(shown) + target.above) < 2) {
        settle();
      }
    };
    // While the page is still too short to get there, each time it grows; the visitor's own scroll ends it.
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(go) : undefined;
    const patience = setTimeout(settle, PATIENCE_MS);
    for (const gesture of GESTURES) {
      window.addEventListener(gesture, settle, { passive: true });
    }
    observer?.observe(document.body);
    go();
    return () => {
      observer?.disconnect();
      clearTimeout(patience);
      for (const gesture of GESTURES) {
        window.removeEventListener(gesture, settle);
      }
    };
  }, [list, id, loaded, loadingMore, canLoadMore, loadMore]);
}

const GESTURES = ['wheel', 'touchmove', 'keydown'] as const;
