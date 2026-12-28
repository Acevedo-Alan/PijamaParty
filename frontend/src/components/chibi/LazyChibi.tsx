import { lazy, Suspense, type ComponentProps, type ComponentType } from 'react';
import type { Chibi as Drawing } from './Chibi.tsx';

type ChibiProps = ComponentProps<typeof Drawing>;

const load = () => import('./Chibi.tsx');

/** It is only a drawing: when it cannot be fetched (no connection), whoever shows it goes on without it. */
const Chibi = lazy(async (): Promise<{ default: ComponentType<ChibiProps> }> => {
  try {
    return { default: (await load()).Chibi };
  } catch {
    return { default: () => null };
  }
});

/** Fetches the drawing before it shows. */
export function preloadChibi(): void {
  load().catch(() => undefined);
}

/**
 * The store's chibi in a chunk of its own, for pages of the first load (the search and the 404 page, T-E7-49) and for
 * the cart panel, which every page prefetches (T-E6-28): the drawing and its stylesheet are fetched only when one of
 * their empty states shows. Until then an empty box with the same class holds its place, so nothing shifts when it
 * arrives.
 */
export function LazyChibi(props: ChibiProps) {
  return (
    <Suspense fallback={<span className={props.className} aria-hidden="true" />}>
      <Chibi {...props} />
    </Suspense>
  );
}
