import { useInfiniteQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { fetchProductSummaries, type ProductListFilter, type ProductSummary } from './productsApi.ts';

const LIST_KEY = ['admin', 'products', 'list'] as const;

interface SummaryPage {
  items: ProductSummary[];
  hasMore: boolean;
}

/**
 * T-E8-40: every product the server's filters let through. The first page shows as soon as it arrives; the rest are
 * read behind it, so the counters, the sorting and the pages cover the whole list. `complete` says when they do.
 * The state and what is missing are filtered here (productListView.ts), as their chips count every product.
 */
export function useProductList({ q, categoryId, stock }: Omit<ProductListFilter, 'readiness' | 'state'>) {
  const query = useInfiniteQuery({
    queryKey: [...LIST_KEY, q, categoryId, stock],
    queryFn: ({ pageParam, signal }) =>
      fetchProductSummaries({ q, categoryId, state: null, stock, readiness: null }, pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: (last, _pages, page) => (last.hasMore ? page + 1 : undefined),
  });
  const { hasNextPage, isFetching, isFetchNextPageError, fetchNextPage } = query;
  useEffect(() => {
    if (hasNextPage && !isFetching && !isFetchNextPageError) {
      void fetchNextPage();
    }
  }, [hasNextPage, isFetching, isFetchNextPageError, fetchNextPage]);
  const items = useMemo(() => query.data?.pages.flatMap((page) => page.items) ?? [], [query.data]);
  return { query, items, complete: query.isSuccess && !hasNextPage };
}

/**
 * Changes some rows of the lists already read, so a published product does not jump away or wait for the whole list to
 * be read again; the next visit reads it.
 */
export function usePatchProducts() {
  const queryClient = useQueryClient();
  return (ids: ReadonlySet<string>, change: Partial<ProductSummary>) => {
    queryClient.setQueriesData<InfiniteData<SummaryPage>>({ queryKey: LIST_KEY }, (data) =>
      data === undefined
        ? data
        : {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              items: page.items.map((item) => (ids.has(item.id) ? { ...item, ...change } : item)),
            })),
          },
    );
    void queryClient.invalidateQueries({ queryKey: ['admin', 'products'], refetchType: 'none' });
  };
}
