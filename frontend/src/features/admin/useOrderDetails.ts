import { useQueries, useQuery } from '@tanstack/react-query';
import { storeDay } from '../../i18n/formatDate.ts';
import { fetchActivity } from './activityApi.ts';
import type { AdminOrder, OrderStatus } from './ordersApi.ts';
import { fetchStockOverview } from './stockApi.ts';

/** Pages of "Actividad" read at most to date an order's steps: 200 changes of orders within its own days. */
const ACTIVITY_PAGES = 4;
/** Lines whose photo is asked for; an order with more shows the rest without one. */
const COVERS = 12;

/** The steps an administrator gives, each recorded in "Actividad" (UC-37) when it happens. */
const RECORDED: Partial<Record<OrderStatus, readonly OrderStatus[]>> = {
  PREPARING: ['PREPARING'],
  SHIPPED: ['PREPARING', 'SHIPPED'],
  DELIVERED: ['PREPARING', 'SHIPPED'],
  CANCELLED: ['CANCELLED'],
};

export type StepDates = Partial<Record<OrderStatus, Date>>;

/**
 * T-E8-46: when an order was prepared, shipped or cancelled. The order itself only keeps when it was placed and
 * delivered, so the others come from "Actividad", read within the order's own days. Whatever is not found has no date.
 */
export function useStepDates(order: AdminOrder): StepDates {
  const wanted = RECORDED[order.status] ?? [];
  const dates = useQuery({
    queryKey: ['admin', 'orders', 'step-dates', order.id, order.status],
    queryFn: async ({ signal }) => {
      const found: StepDates = {};
      const filter = { area: 'ORDERS', from: storeDay(order.createdAt), to: storeDay(order.updatedAt) } as const;
      for (let page = 0; page < ACTIVITY_PAGES; page++) {
        const { items, hasMore } = await fetchActivity(filter, page, signal);
        for (const entry of items) {
          const status = entry.changes.find((change) => change.field === 'status')?.after;
          const step = wanted.find((candidate) => candidate === status);
          if (entry.action === 'ORDER_STATUS_CHANGED' && entry.subject.id === order.id && step !== undefined) {
            found[step] = entry.occurredAt;
          }
        }
        if (!hasMore || wanted.every((step) => found[step] !== undefined)) {
          break;
        }
      }
      return found;
    },
    enabled: wanted.length > 0,
    retry: false,
  });
  return dates.data ?? {};
}

/**
 * The photo of each line's product by SKU, from the Stock screen's search (T-E8-41), which carries it. A variant that is
 * no longer active has none.
 */
export function useLineCovers(skus: readonly string[]): ReadonlyMap<string, string> {
  return useQueries({
    queries: [...new Set(skus)].filter((sku) => sku !== '').slice(0, COVERS).map((sku) => ({
      queryKey: ['admin', 'line-cover', sku],
      queryFn: async ({ signal }: { signal: AbortSignal }) => {
        const { items } = await fetchStockOverview({ filter: 'ALL', q: sku, categoryId: null }, 0, signal);
        return { sku, coverUrl: items.find((row) => row.sku === sku)?.coverUrl ?? null };
      },
      staleTime: 5 * 60 * 1000,
      retry: false,
    })),
    combine: (answers) =>
      new Map(answers.flatMap(({ data }) => (data?.coverUrl ? [[data.sku, data.coverUrl] as const] : []))),
  });
}
