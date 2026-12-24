import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, type PointerEvent } from 'react';
import { useIsPreview } from './previewMode.ts';
import { fetchProductDetail } from './productDetailApi.ts';
import { productDetailKey } from './useProductDetail.ts';

/** How long a mouse rests on a card before its page is read ahead: a sweep across the grid asks for nothing. */
export const PREFETCH_HOVER_MS = 80;

/**
 * T-E7-90: reads a product's page data ahead (UC-03, the query the page itself uses), when a mouse rests on its card
 * for 80 ms or a finger touches it, so the page usually opens with it already there. A product read in the last
 * minute is not asked again (the query client's 60 s freshness).
 */
export function usePrefetchProduct(slug: string) {
  const queryClient = useQueryClient();
  const preview = useIsPreview();
  const timer = useRef<number | undefined>(undefined);

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
    },
    [],
  );

  function prefetch() {
    if (preview) {
      return;
    }
    // Fresh data is returned as it is; a failure is left for the page itself to show.
    queryClient
      .query({ queryKey: productDetailKey(slug), queryFn: ({ signal }) => fetchProductDetail(slug, signal) })
      .catch(() => undefined);
  }

  return {
    onPointerEnter: (event: PointerEvent) => {
      if (event.pointerType === 'mouse') {
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(prefetch, PREFETCH_HOVER_MS);
      }
    },
    onPointerLeave: () => {
      window.clearTimeout(timer.current);
    },
    // A finger (or a pen) commits sooner: the touch itself is the intent.
    onPointerDownCapture: (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') {
        prefetch();
      }
    },
  };
}
