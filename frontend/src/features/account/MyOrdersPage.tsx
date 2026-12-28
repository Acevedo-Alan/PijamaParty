import { useInfiniteQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, Navigate } from 'react-router';
import { NightLoader } from '../../components/NightLoader.tsx';
import { es } from '../../i18n/es.ts';
import { AccountEmpty } from './AccountEmpty.tsx';
import { SIGN_IN_PATH } from './AccountLink.tsx';
import type { OrderStatus } from '../orders/orderTrackingApi.ts';
import { fetchMyOrders, MY_ORDERS_KEY } from './myOrdersApi.ts';
import { MyOrderCard } from './OrderCard.tsx';
import { useCustomer } from './useCustomer.ts';
import '../../components/OrnateCard.css';
import './account.css';
import './accountHome.css';

const messages = es.account.orders;

/** T-E7-144: which orders show. The cancelled and expired ones are neither on their way nor delivered: only in "Todos". */
type Filter = 'all' | 'ongoing' | 'delivered';
const FILTERS: readonly Filter[] = ['all', 'ongoing', 'delivered'];
const ONGOING: ReadonlySet<OrderStatus> = new Set(['AWAITING_PAYMENT', 'PAID', 'PREPARING', 'SHIPPED']);

function matches(filter: Filter, status: OrderStatus): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'ongoing':
      return ONGOING.has(status);
    case 'delivered':
      return status === 'DELIVERED';
  }
}

/**
 * UC-22 (T-E4-07): the signed-in customer's orders at /cuenta/pedidos, newest first, 20 at a time with "Ver más"; a
 * visitor who is not signed in goes to sign in. T-E7-64: each order is a card of its family of status (OrderCard.tsx).
 * T-E7-144: "Todos", "En curso" and "Entregados" choose among the orders already read; "Ver más" reads the next ones.
 */
export function MyOrdersPage() {
  const customer = useCustomer();
  const [filter, setFilter] = useState<Filter>('all');
  const orders = useInfiniteQuery({
    queryKey: MY_ORDERS_KEY,
    queryFn: ({ pageParam, signal }) => fetchMyOrders(pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: (last, all) => (last?.hasMore === true ? all.length : undefined),
    enabled: customer !== undefined && customer !== null,
  });

  if (customer === null || orders.data?.pages.some((page) => page === null) === true) {
    return <Navigate to={SIGN_IN_PATH} replace />;
  }

  const list = orders.data?.pages.flatMap((page) => page?.orders ?? []);

  const shown = list?.filter((order) => matches(filter, order.status));

  return (
    <div className="account-page my-orders">
      <title>{`${messages.title} | ${es.store.name}`}</title>
      <h1>{messages.title}</h1>
      <span className="filigree" aria-hidden="true" />
      {orders.isPending && <NightLoader>{messages.loading}</NightLoader>}
      {orders.isError && list === undefined && (
        <div className="address-load-error" role="alert">
          <p>{messages.loadError}</p>
          <button type="button" className="btn" onClick={() => void orders.refetch()}>
            {messages.retry}
          </button>
        </div>
      )}
      {list?.length === 0 && (
        // T-E7-49: the store's chibi with an empty little bag.
        <AccountEmpty pose="orders" text={messages.empty}>
          <Link className="btn" to="/">
            {messages.goShopping}
          </Link>
        </AccountEmpty>
      )}
      {list !== undefined && list.length > 0 && (
        <div className="order-filter" role="group" aria-label={messages.filter.label}>
          {FILTERS.map((each) => (
            <button
              key={each}
              type="button"
              aria-pressed={filter === each}
              onClick={() => {
                setFilter(each);
              }}
            >
              {messages.filter[each]}
            </button>
          ))}
        </div>
      )}
      {/* Always there, so an empty filter is announced. */}
      <p className="order-filter-empty" role="status">
        {list !== undefined && list.length > 0 && shown?.length === 0 && filter !== 'all'
          ? messages.filter.none[orders.hasNextPage ? 'soFar' : filter]
          : ''}
      </p>
      {shown !== undefined && shown.length > 0 && (
        <ul className="my-order-list">
          {shown.map((order) => (
            <li key={order.id}>
              <MyOrderCard order={order} />
            </li>
          ))}
        </ul>
      )}
      {orders.hasNextPage && (
        <button
          type="button"
          className="btn btn-secondary"
          disabled={orders.isFetchingNextPage}
          onClick={() => void orders.fetchNextPage()}
        >
          {orders.isFetchingNextPage ? messages.loadingMore : messages.more}
        </button>
      )}
      {orders.isFetchNextPageError && (
        <p className="address-load-error" role="alert">
          {messages.moreError}
        </p>
      )}
    </div>
  );
}
