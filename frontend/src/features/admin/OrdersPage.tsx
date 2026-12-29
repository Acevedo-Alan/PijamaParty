import { useInfiniteQuery, useQueries, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, X } from 'lucide-react';
import { useEffect, type MouseEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { LazyChibi } from '../../components/chibi/LazyChibi.tsx';
import { StatusBadge } from '../../components/ui/StatusBadge.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { cn } from '../../components/ui/cn.ts';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { Field, FieldInput, FieldLabel } from '../../components/ui/Field.tsx';
import { FilterChip } from '../../components/ui/FilterChip.tsx';
import { ListDetail, ListDetailRow, ListDetailRows } from '../../components/ui/ListDetail.tsx';
import { ListSkeleton } from '../../components/ui/Skeleton.tsx';
import { ListEmpty } from './ListEmpty.tsx';
import { es } from '../../i18n/es.ts';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import { DateFilter } from './DateFilter.tsx';
import { WORKLOAD_COUNTS_KEY } from './dashboardApi.ts';
import { listReturn } from './listReturn.ts';
import { OpenOrder } from './OrderCard.tsx';
import { fetchOrders, ORDER_STATUSES, type OrderListFilter, type OrderStatus, type OrderSummary } from './ordersApi.ts';
import { isClosed, ORDER_TONE } from './statusTone.ts';
import { defaultView, mergeStatusPages, ORDER_VIEW_NAMES, ORDER_VIEWS, type StatusPage } from './orderViews.ts';
import { ScreenTitle } from './ScreenTitle.tsx';
import { changedParams } from './searchParams.ts';
import { useTypedSearch } from './useTypedSearch.ts';
import { whenPlaced } from './whenPlaced.ts';

const messages = esAdmin.orderList;
const VIEW_PARAM = 'vista';
const STATUS_PARAM = 'estado';
const SEARCH_PARAM = 'buscar';
const FROM_PARAM = 'desde';
const TO_PARAM = 'hasta';
const OPEN_PARAM = 'pedido';
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** The order number of UC-29, as the server reads it: 1001 or #1001. */
const ORDER_NUMBER = /^#?\d{1,18}$/;
const MAX_SEARCH = 100;
/** Statuses with a counter: every tab's but "Todos", which has none. */
const COUNTED = ORDER_VIEW_NAMES.flatMap((view): readonly OrderStatus[] => ORDER_VIEWS[view] ?? []);
/** A page just read for a tab's counter serves its list too. */
const SHARED_MS = 5_000;

/** The filters in the address, so they survive opening an order and coming back. */
function filterOf(params: URLSearchParams): OrderListFilter {
  const status = params.get(STATUS_PARAM);
  const date = (name: string) => {
    const value = params.get(name);
    return value !== null && DATE.test(value) ? value : null;
  };
  const q = params.get(SEARCH_PARAM)?.trim() ?? '';
  return {
    status: ORDER_STATUSES.find((value) => value === status) ?? null,
    q: q === '' || !validSearch(q) ? null : q,
    from: date(FROM_PARAM),
    to: date(TO_PARAM),
  };
}

/** UC-18: an order number, or 2 to 100 characters of the buyer's name or email; blank is no search. */
function validSearch(typed: string): boolean {
  const text = typed.trim();
  // Code points, as the server counts them.
  const length = Array.from(text).length;
  return text === '' || ORDER_NUMBER.test(text) || (length >= 2 && length <= MAX_SEARCH);
}

/** The first page of one status, kept under one key for the tab's counter and for its list. */
function firstPageQuery(filter: OrderListFilter, status: OrderStatus | null) {
  return {
    queryKey: ['admin', 'orders', 'first-page', status, filter.q, filter.from, filter.to] as const,
    queryFn: async ({ signal }: { signal: AbortSignal }): Promise<StatusPage> => ({
      status,
      ...(await fetchOrders({ ...filter, status }, 0, signal)),
    }),
    staleTime: SHARED_MS,
  };
}

/**
 * UC-18 at /admin/pedidos (T-E8-46): the orders in tabs by what there is to do with them, each with its counter, and
 * the open one beside the list. The tab, the filters and the open order (`?pedido=`) are in the address. The server
 * filters by one status, so a tab of two reads each apart and joins them, 50 of each at a time.
 */
export function OrdersPage() {
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const filter = filterOf(params);
  const open = params.get(OPEN_PARAM);
  const view = ORDER_VIEW_NAMES.find((name) => name === params.get(VIEW_PARAM)) ?? defaultView(filter);
  // A link of the summary may ask for one status of the tab ("Pedidos pagados por preparar").
  const statuses: readonly (OrderStatus | null)[] = filter.status === null ? (ORDER_VIEWS[view] ?? [null]) : [filter.status];
  const invalidPeriod = filter.from !== null && filter.to !== null && filter.from > filter.to;
  const filtered = filter.q !== null || filter.from !== null || filter.to !== null;
  const change = (changes: Record<string, string | null>) => {
    // Typing or dating keeps the tab, also when it was the default one.
    setParams(changedParams(params, { [VIEW_PARAM]: view, ...changes }), { replace: true, preventScrollReset: true });
  };
  const search = useTypedSearch(filter.q ?? '', (q) => { change({ [SEARCH_PARAM]: q }); }, validSearch);

  const counts = useQueries({
    queries: COUNTED.map((status) => ({ ...firstPageQuery(filter, status), enabled: !invalidPeriod })),
    combine: (answers) => new Map(answers.flatMap(({ data }) => (data === undefined ? [] : [[data.status, data] as const]))),
  });
  const orders = useInfiniteQuery({
    queryKey: ['admin', 'orders', 'list', statuses, filter.q, filter.from, filter.to],
    queryFn: ({ pageParam: { page, of }, signal }) =>
      Promise.all(
        of.map(async (status): Promise<StatusPage> =>
          page === 0
            ? queryClient.query(firstPageQuery(filter, status))
            : { status, ...(await fetchOrders({ ...filter, status }, page, signal)) },
        ),
      ),
    initialPageParam: { page: 0, of: statuses },
    getNextPageParam: (last, _pages, { page }) => {
      const of = last.filter((read) => read.hasMore).map((read) => read.status);
      return of.length === 0 ? undefined : { page: page + 1, of };
    },
    // T-E8-49: the rows stay while a search is read, so the one being pressed does not vanish under the finger.
    placeholderData: (previous, query) =>
      sameButSearch(query?.queryKey, [statuses, filter.from, filter.to]) ? previous : undefined,
    enabled: !invalidPeriod,
  });
  const items = mergeStatusPages(orders.data?.pages.flat() ?? []);

  // T-E8-05: the menu's count of paid orders is read again whenever the list loads from its start, alongside it
  // (T-E8-23: here and not inside the query function, which also runs on every retry). A count already on its way is
  // kept, not sent again. "Show more" adds a page and does not touch the count.
  const loadedFromStart = orders.data?.pages.length === 1 && !orders.isPlaceholderData;
  const loadedAt = orders.dataUpdatedAt;
  useEffect(() => {
    if (loadedFromStart) {
      void queryClient.invalidateQueries({ queryKey: WORKLOAD_COUNTS_KEY }, { cancelRefetch: false });
    }
  }, [queryClient, loadedFromStart, loadedAt]);

  /** A tab's counter: the orders of its statuses, "50+" past the first page of any; null until all are read. */
  function countOf(name: (typeof ORDER_VIEW_NAMES)[number]): string | null {
    const read = ORDER_VIEWS[name]?.map((status) => counts.get(status));
    if (read === undefined || read.some((page) => page === undefined)) {
      return null;
    }
    const total = read.reduce((sum, page) => sum + (page?.items.length ?? 0), 0);
    return read.some((page) => page?.hasMore) ? messages.atLeast(total) : String(total);
  }

  const close = () => {
    setParams(changedParams(params, { [OPEN_PARAM]: null }), { preventScrollReset: true });
  };
  const empty = filtered ? messages.emptyFiltered : view === 'hacer' && filter.status === null ? messages.emptyToDo : view === 'todos' ? messages.empty : messages.emptyInStatus;

  return (
    <>
      {open === null && <title>{`${messages.title} | ${esAdmin.title}`}</title>}
      {/* On a phone the open order has the whole screen. */}
      <div className={cn('flex flex-col gap-4', open !== null && 'max-[1023px]:hidden')}>
        <div className="admin-title-row">
          <ScreenTitle screen="orders">{messages.title}</ScreenTitle>
        </div>
        <nav aria-label={messages.views} className="flex flex-wrap gap-x-1 border-b border-border">
          {ORDER_VIEW_NAMES.map((name) => {
            const count = countOf(name);
            return (
              <Link
                key={name}
                to={{ search: changedParams(params, { [VIEW_PARAM]: name, [STATUS_PARAM]: null, [OPEN_PARAM]: null }).toString() }}
                replace
                preventScrollReset
                {...(name === view ? { 'aria-current': 'page' } : {})}
                aria-label={count === null ? messages.viewNames[name] : messages.viewCount(messages.viewNames[name], count)}
                className={cn(
                  '-mb-px gap-1.5 border-b-2 border-transparent px-3 text-sm no-underline! transition-colors duration-[var(--dur-fast)] max-[639px]:px-2',
                  'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring',
                  name === view ? 'border-primary! font-bold text-primary-text' : 'font-medium text-muted-foreground hover:text-foreground',
                )}
              >
                {messages.viewNames[name]}
                {count !== null && (
                  <span className={cn('rounded-full px-1.5 py-0.5 text-xs font-bold tabular-nums', name === view ? 'bg-accent text-accent-foreground' : 'bg-muted')}>
                    {count}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
        <div role="search" aria-label={messages.filters} className="flex flex-wrap items-start gap-3">
          <Field className="min-w-60 flex-1 min-[860px]:max-w-md" error={search.valid ? undefined : messages.searchInvalid}>
            <FieldLabel className="visually-hidden">{messages.search}</FieldLabel>
            <FieldInput
              name={SEARCH_PARAM}
              type="search"
              value={search.typed}
              maxLength={MAX_SEARCH}
              placeholder={messages.searchHint}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => {
                search.setTyped(event.target.value);
              }}
            />
          </Field>
          <DateFilter
            className="min-[640px]:pt-1"
            label={messages.placedIn}
            fromLabel={messages.from}
            toLabel={messages.to}
            from={filter.from}
            to={filter.to}
            problem={invalidPeriod ? messages.invalidPeriod : undefined}
            onChange={(from, to) => {
              change({ [FROM_PARAM]: from, [TO_PARAM]: to });
            }}
          />
          {filter.status !== null && (
            <FilterChip
              pressed
              className="min-[640px]:mt-1"
              onClick={() => {
                change({ [STATUS_PARAM]: null });
              }}
            >
              {messages.onlyStatus(es.tracking.statuses[filter.status])}
              <X aria-hidden="true" className="size-4" />
              <span className="visually-hidden">{messages.clearStatus}</span>
            </FilterChip>
          )}
        </div>
      </div>
      <ListDetail
        wideList
        selected={open}
        onClose={close}
        detailLabel={messages.card}
        list={
          <>
            {orders.isPending && !invalidPeriod && <ListSkeleton />}
            {orders.isError && items.length === 0 && (
              <div role="alert">
                <p>{esAdmin.loadError}</p>
                <button type="button" className="btn" onClick={() => void orders.refetch()}>
                  {esAdmin.retry}
                </button>
              </div>
            )}
            {orders.isPlaceholderData && items.length === 0 && <ListSkeleton />}
            {orders.isSuccess && !orders.isPlaceholderData && items.length === 0 && <ListEmpty filtered={filtered}>{empty}</ListEmpty>}
            {items.length > 0 && (
              <div className="order-table">
                <OrderHead />
                <ListDetailRows aria-label={messages.title}>
                {items.map((order) => (
                  <OrderRow
                    key={order.id}
                    order={order}
                    open={order.id === open}
                    search={changedParams(params, { [SEARCH_PARAM]: search.next, [OPEN_PARAM]: order.id }).toString()}
                    onOpen={search.onOpen}
                  />
                ))}
                </ListDetailRows>
              </div>
            )}
            {orders.isFetchNextPageError && <p role="alert">{esAdmin.loadError}</p>}
            {orders.hasNextPage && !orders.isPlaceholderData && (
              <button
                type="button"
                className="btn btn-secondary show-more-btn"
                disabled={orders.isFetchingNextPage}
                onClick={() => void orders.fetchNextPage()}
              >
                {orders.isFetchingNextPage ? esAdmin.loading : esAdmin.showMore}
              </button>
            )}
          </>
        }
        detail={
          open === null ? (
            <EmptyState picture={<LazyChibi mood="idle" pose="guide" className="block size-20" />} title={messages.chooseOne}>
              {messages.chooseOneHint}
            </EmptyState>
          ) : (
            <div className="flex min-w-0 flex-col gap-4">
              <Button variant="ghost" className="self-start min-[1024px]:hidden" onClick={close}>
                <ArrowLeft aria-hidden="true" />
                {messages.back}
              </Button>
              <OpenOrder key={open} orderId={open} heading="h2" slipState={listReturn(`?${params.toString()}`)} />
            </div>
          )
        }
      />
    </>
  );
}

/** Whether a list read before differs only in its search. */
function sameButSearch(before: readonly unknown[] | undefined, [statuses, from, to]: readonly unknown[]): boolean {
  return before !== undefined && JSON.stringify([before[3], before[5], before[6]]) === JSON.stringify([statuses, from, to]);
}

/** The names of the columns, in sight while the orders scroll. Each row says its own values, so it is not read. */
function OrderHead() {
  const { columns } = messages;
  return (
    <div className="order-head" aria-hidden="true">
      <span className="order-row">
        <span className="order-number">{columns.number}</span>
        <span className="order-when">{columns.placed}</span>
        <span className="order-buyer">{columns.buyer}</span>
        <span className="order-city">{columns.destination}</span>
        <span className="order-total">{columns.total}</span>
        <span className="order-status">{columns.status}</span>
      </span>
    </div>
  );
}

interface OrderRowProps {
  order: OrderSummary;
  open: boolean;
  search: string;
  onOpen: (event: MouseEvent) => void;
}

function OrderRow({ order, open, search, onOpen }: OrderRowProps) {
  return (
    <ListDetailRow rowKey={order.id} open={open} to={{ search }} onOpen={onOpen}>
      {/* What ended without a sale steps back; its text keeps a readable contrast. */}
      <span className={cn('order-row', isClosed(order.status) && 'text-muted-foreground')}>
        <span className="order-number">{messages.number(order.number)}</span>{' '}
        <span className="order-buyer truncate">{order.buyerName}</span>{' '}
        <span className="order-total">{formatMoney(order.totalCents)}</span>{' '}
        <span className="order-where">
          <span className="order-when shrink-0">{whenPlaced(order.createdAt)}</span>{' '}
          <span className="order-city truncate">{messages.destination(order.city, es.provinces[order.province])}</span>
        </span>{' '}
        <StatusBadge tone={ORDER_TONE[order.status]} className="order-status">
          {es.tracking.statuses[order.status]}
        </StatusBadge>
      </span>
    </ListDetailRow>
  );
}
