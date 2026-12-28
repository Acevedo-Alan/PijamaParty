import type { OrderListFilter, OrderStatus, OrderSummary } from './ordersApi.ts';

/** The tabs of "Pedidos" (T-E8-46), by their name in the address, each with its statuses; null is every status. */
export const ORDER_VIEWS = {
  hacer: ['PAID', 'PREPARING'],
  enviados: ['SHIPPED'],
  pendientes: ['AWAITING_PAYMENT'],
  cerrados: ['EXPIRED', 'CANCELLED'],
  todos: null,
} as const satisfies Record<string, readonly OrderStatus[] | null>;
export type OrderView = keyof typeof ORDER_VIEWS;
export const ORDER_VIEW_NAMES = Object.keys(ORDER_VIEWS) as OrderView[];

/** What an address without `vista` opens on: the work to do, or every order when it brings a search or a status. */
export function defaultView(filter: OrderListFilter): OrderView {
  if (filter.status !== null) {
    const { status } = filter;
    return ORDER_VIEW_NAMES.find((view) => (ORDER_VIEWS[view] as readonly OrderStatus[] | null)?.includes(status)) ?? 'todos';
  }
  return filter.q === null ? 'hacer' : 'todos';
}

/** One read of the server's list, which filters by one status: null for all of them. */
export interface StatusPage {
  status: OrderStatus | null;
  items: OrderSummary[];
  hasMore: boolean;
}

/**
 * The orders of several statuses as one list, newest first. Each status is read apart, 50 at a time: an order older
 * than the last one read of a status with more behind it waits, since one of those could go before it.
 */
export function mergeStatusPages(pages: readonly StatusPage[]): OrderSummary[] {
  const lastOf = new Map<OrderStatus | null, StatusPage>();
  for (const page of pages) {
    lastOf.set(page.status, page);
  }
  const reached = Math.max(
    Number.NEGATIVE_INFINITY,
    ...Array.from(lastOf.values(), (page) => (page.hasMore ? (page.items.at(-1)?.createdAt.getTime() ?? 0) : Number.NEGATIVE_INFINITY)),
  );
  return pages
    .flatMap((page) => page.items)
    .filter((order) => order.createdAt.getTime() >= reached)
    .sort((one, other) => other.createdAt.getTime() - one.createdAt.getTime() || other.number - one.number);
}
