import { useState } from 'react';
import { Link } from 'react-router';
import { Drawer } from '../../components/ui/Drawer.tsx';
import { FilterChip } from '../../components/ui/FilterChip.tsx';
import { ListSkeleton } from '../../components/ui/Skeleton.tsx';
import { esAdmin } from '../../i18n/esAdmin.ts';
import type { ListReturn } from './listReturn.ts';
import type { StockRow } from './stockApi.ts';
import { MovementList, useStockHistory } from './StockMovements.tsx';
import { rowsOf, variantName, type StockProduct } from './stockView.ts';

const messages = esAdmin.stockOverview;

/** T-E8-47: the history of each size of a product (UC-07), beside the list; a chip per size when it has several. */
export function MovementsDrawer({ product, opened, onClose }: { product: StockProduct; opened: ListReturn; onClose: () => void }) {
  const rows = rowsOf(product);
  const [chosen, setChosen] = useState(rows[0]);
  return (
    <Drawer title={messages.historyOf(product.name)} closeLabel={messages.closeHistory} onClose={onClose}>
      {rows.length > 1 && (
        <div role="group" aria-label={messages.size} className="flex flex-wrap gap-2">
          {rows.map((row) => (
            <FilterChip
              key={row.variantId}
              pressed={row.variantId === chosen?.variantId}
              onClick={() => {
                setChosen(row);
              }}
            >
              {variantName(row, product.lines.length > 1)}
            </FilterChip>
          ))}
        </div>
      )}
      {chosen !== undefined && <History key={chosen.variantId} row={chosen} opened={opened} />}
    </Drawer>
  );
}

function History({ row, opened }: { row: StockRow; opened: ListReturn }) {
  const history = useStockHistory(row.variantId);
  const first = history.data?.pages[0];
  return (
    <>
      {history.isPending && <ListSkeleton rows={3} />}
      {history.isError && first === undefined && (
        <div role="alert">
          <p>{esAdmin.loadError}</p>
          <button type="button" className="btn" onClick={() => void history.refetch()}>
            {esAdmin.retry}
          </button>
        </div>
      )}
      {first?.status === 'unknownVariant' && <p role="alert">{esAdmin.stock.variantNotFound}</p>}
      {first?.status === 'listed' && (
        <>
          <p className="m-0 font-semibold">{esAdmin.stock.onHand(first.onHand)}</p>
          {row.reserved > 0 && <p className="m-0 text-sm text-muted-foreground">{messages.held(row.reserved, row.available)}</p>}
          <MovementList history={history} className="admin-list" />
        </>
      )}
      <Link to={`/admin/productos/${row.productId}/variantes/${row.variantId}/stock`} state={opened} className="text-sm">
        {messages.openHistory}
      </Link>
    </>
  );
}
