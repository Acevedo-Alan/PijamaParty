import { useState } from 'react';
import { Link } from 'react-router';
import { Foldout } from '../../components/Foldout.tsx';
import { LoadingRows } from '../../components/LoadingRows.tsx';
import { es } from '../../i18n/es.ts';
import { AccountEmpty } from './AccountEmpty.tsx';
import type { OrderGroup } from '../orders/orderState.ts';
import type { MyOrderSummary } from './myOrdersApi.ts';
import { MyOrderCard } from './OrderCard.tsx';
import { ToSignIn } from './ToSignIn.tsx';
import { useCurrentOrders } from './useCurrentOrders.ts';
import { useCustomer } from './useCustomer.ts';
import { useMyOrders } from './useMyOrders.ts';
import '../../components/OrnateCard.css';
import './account.css';
import './accountHome.css';

const messages = es.account.orders;

/** T-E7-144, T-E7-151: which orders show, by their state's group. The cancelled ones are only in "Todos". */
type Filter = 'all' | Exclude<OrderGroup, 'cancelled'>;
const FILTERS: readonly Filter[] = ['all', 'ongoing', 'delivered', 'expired'];

/**
 * UC-22 (T-E4-07): the signed-in customer's orders at /cuenta/pedidos, newest first, 20 at a time with "Ver más"; a
 * visitor who is not signed in goes to sign in. T-E7-64: each order is a card of its family of status (OrderCard.tsx).
 * T-E7-144: the filters choose among the orders already read; "Ver más" reads the next ones. T-E7-151: in "Todos" the
 * expired ones are together at the end, folded.
 */
export function MyOrdersPage() {
  const customer = useCustomer();
  const [filter, setFilter] = useState<Filter>('all');
  const orders = useMyOrders(customer !== undefined && customer !== null);

  const list = orders.data?.pages.flatMap((page) => page?.orders ?? []);
  const currentOf = useCurrentOrders(list);

  if (customer === null || orders.data?.pages.some((page) => page === null) === true) {
    return <ToSignIn />;
  }

  const groupOf = (order: MyOrderSummary) => currentOf(order).state.group;
  const shown = list?.filter((order) => filter === 'all' || groupOf(order) === filter);
  const folded = filter === 'all' ? (shown ?? []).filter((order) => groupOf(order) === 'expired') : [];
  const unfolded = shown?.filter((order) => !folded.includes(order)) ?? [];
  const cards = (orders: readonly MyOrderSummary[]) => (
    <ul className="my-order-list">
      {orders.map((order) => (
        <li key={order.id}>
          <MyOrderCard order={order} current={currentOf(order)} />
        </li>
      ))}
    </ul>
  );

  return (
    <div className="account-page my-orders">
      <title>{`${messages.title} | ${es.store.name}`}</title>
      <h1>{messages.title}</h1>
      <span className="filigree" aria-hidden="true" />
      {orders.isPending && <LoadingRows>{messages.loading}</LoadingRows>}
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
      {unfolded.length > 0 && cards(unfolded)}
      {folded.length > 0 && (
        <div className="my-order-expired">
          <Foldout title={messages.expiredGroup(folded.length)}>{cards(folded)}</Foldout>
        </div>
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
