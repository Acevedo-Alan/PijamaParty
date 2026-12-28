import { useInfiniteQuery } from '@tanstack/react-query';
import { Button } from '../../components/ui/Button.tsx';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { formatDateTime } from '../../i18n/formatDate.ts';
import { fetchMovements, type StockMovement } from './stockApi.ts';

const messages = esAdmin.stock;

export function stockKey(variantId: string) {
  return ['admin', 'stock', variantId] as const;
}

/** A variant's units and its movements, newest first (UC-07), a page at a time. */
export function useStockHistory(variantId: string) {
  return useInfiniteQuery({
    queryKey: stockKey(variantId),
    queryFn: ({ pageParam, signal }) => fetchMovements(variantId, pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: (last, _pages, page) => (last.status === 'listed' && last.hasMore ? page + 1 : undefined),
    staleTime: 0,
  });
}

function MovementItem({ movement }: { movement: StockMovement }) {
  return (
    <li className="admin-card movement">
      <p className="movement-quantity">{messages.signedQuantity(movement.quantity)}</p>
      <p className="movement-reason">{movement.note ?? messages.types[movement.type]}</p>
      <p className="admin-card-meta movement-meta">
        <time dateTime={movement.createdAt.toISOString()}>{formatDateTime(movement.createdAt)}</time> ·{' '}
        {movement.userName ?? messages.unknownUser}
      </p>
    </li>
  );
}

/** The movements already read and "Ver más"; `className` lays them out for a page or for a narrow panel. */
export function MovementList({ history, className }: { history: ReturnType<typeof useStockHistory>; className: string }) {
  const movements = history.data?.pages.flatMap((page) => (page.status === 'listed' ? page.items : [])) ?? [];
  return (
    <>
      {movements.length === 0 ? (
        <p>{messages.noMovements}</p>
      ) : (
        <ol className={className}>
          {movements.map((movement) => (
            <MovementItem key={movement.id} movement={movement} />
          ))}
        </ol>
      )}
      {history.isFetchNextPageError && <p role="alert">{esAdmin.loadError}</p>}
      {history.hasNextPage && (
        <Button className="show-more-btn" disabled={history.isFetchingNextPage} onClick={() => void history.fetchNextPage()}>
          {history.isFetchingNextPage ? esAdmin.loading : esAdmin.showMore}
        </Button>
      )}
    </>
  );
}
