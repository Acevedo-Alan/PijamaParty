import { useInfiniteQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { useEffect, type MouseEvent } from 'react';
import { useSearchParams } from 'react-router';
import { LazyChibi } from '../../components/chibi/LazyChibi.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { Field, FieldInput, FieldLabel, FieldSelect } from '../../components/ui/Field.tsx';
import { FilterChip } from '../../components/ui/FilterChip.tsx';
import { ListDetail, ListDetailRow, ListDetailRows } from '../../components/ui/ListDetail.tsx';
import { ListSkeleton } from '../../components/ui/Skeleton.tsx';
import { ListEmpty } from './ListEmpty.tsx';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { formatDate } from '../../i18n/formatDate.ts';
import { CustomerCard, Initials } from './CustomerCard.tsx';
import { fetchCustomers, type CustomerListFilter, type CustomerSummary } from './customersApi.ts';
import { CUSTOMER_SEGMENTS, inSegment, type CustomerSegment } from './customerSegments.ts';
import { DateFilter } from './DateFilter.tsx';
import { ScreenTitle } from './ScreenTitle.tsx';
import { changedParams } from './searchParams.ts';
import { useTypedSearch } from './useTypedSearch.ts';

const messages = esAdmin.customerList;
const SEARCH_PARAM = 'buscar';
const FROM_PARAM = 'desde';
const TO_PARAM = 'hasta';
const SEGMENT_PARAM = 'grupo';
const ORDER_PARAM = 'orden';
const OPEN_PARAM = 'cliente';
const MOST_ORDERS = 'pedidos';
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_SEARCH = 100;
/** The pages of 50 read by themselves, so the chips count and the order reach 500 customers. */
const PAGES_READ = 10;

const SEGMENT_VALUES: Record<CustomerSegment, string> = {
  WITH_ORDERS: 'con-pedidos',
  WITHOUT_ORDERS: 'sin-pedidos',
  FREQUENT: 'frecuentes',
  NEW: 'nuevos',
};

/** UC-34: 2 to 100 characters of the name or email; blank is no search. */
function validSearch(typed: string): boolean {
  // Code points, as the server counts them.
  const length = Array.from(typed.trim()).length;
  return length === 0 || (length >= 2 && length <= MAX_SEARCH);
}

/** The filters in the address, so they survive leaving and coming back. A value the server would refuse is left out. */
function filterOf(params: URLSearchParams): CustomerListFilter {
  const date = (name: string) => {
    const value = params.get(name);
    return value !== null && DATE.test(value) ? value : null;
  };
  const q = params.get(SEARCH_PARAM)?.trim() ?? '';
  return { q: q === '' || !validSearch(q) ? null : q, from: date(FROM_PARAM), to: date(TO_PARAM) };
}

/**
 * UC-34 at /admin/clientes (T-E8-10, T-E8-44): the registered customers on the left, filtered while the search is
 * typed, by registration date and by group, and the open one's card on the right. All of it is in the address, the open
 * customer too (`?cliente=`), so "Atrás" and a copied link work. The groups and the "más pedidos" order are worked out
 * here from the rows read, the newest 500; the screen says so when there are more.
 */
export function CustomersPage() {
  const [params, setParams] = useSearchParams();
  const filter = filterOf(params);
  const open = params.get(OPEN_PARAM);
  const segment = CUSTOMER_SEGMENTS.find((candidate) => SEGMENT_VALUES[candidate] === params.get(SEGMENT_PARAM)) ?? null;
  const byOrders = params.get(ORDER_PARAM) === MOST_ORDERS;
  const invalidPeriod = filter.from !== null && filter.to !== null && filter.from > filter.to;
  const filtered = filter.q !== null || filter.from !== null || filter.to !== null || segment !== null;
  const change = (changes: Record<string, string | null>) => {
    setParams(changedParams(params, changes), { replace: true, preventScrollReset: true });
  };
  const search = useTypedSearch(filter.q ?? '', (q) => { change({ [SEARCH_PARAM]: q }); }, validSearch);
  const customers = useInfiniteQuery({
    queryKey: ['admin', 'customers', 'list', filter.q, filter.from, filter.to],
    queryFn: ({ pageParam, signal }) => fetchCustomers(filter, pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: (last, _pages, page) => (last.hasMore ? page + 1 : undefined),
    // T-E8-49: the rows stay while a search is read, so the one being pressed does not vanish under the finger.
    placeholderData: (previous, query) =>
      query?.queryKey[4] === filter.from && query.queryKey[5] === filter.to ? previous : undefined,
    enabled: !invalidPeriod,
  });
  const { hasNextPage, isFetching, isFetchNextPageError, fetchNextPage } = customers;
  const pagesRead = customers.data?.pages.length ?? 0;
  useEffect(() => {
    if (hasNextPage && !isFetching && !isFetchNextPageError && pagesRead < PAGES_READ) {
      void fetchNextPage();
    }
  }, [hasNextPage, isFetching, isFetchNextPageError, pagesRead, fetchNextPage]);

  const read = customers.data?.pages.flatMap((page) => page.items) ?? [];
  const shown = segment === null ? read : read.filter((customer) => inSegment(customer, segment));
  // The server's order is the newest first; a stable sort keeps it between equal counts.
  const rows = byOrders ? shown.toSorted((one, other) => other.orders - one.orders) : shown;

  const list = (
    <>
      <div className="admin-title-row">
        <ScreenTitle screen="customers">{messages.title}</ScreenTitle>
      </div>
      <div role="search" aria-label={messages.filters} className="flex flex-col gap-3">
        <Field error={search.valid ? undefined : messages.searchInvalid}>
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
        <div role="group" aria-label={messages.segments} className="flex flex-wrap gap-2">
          {CUSTOMER_SEGMENTS.map((candidate) => (
            <FilterChip
              key={candidate}
              pressed={segment === candidate}
              count={read.filter((customer) => inSegment(customer, candidate)).length}
              onClick={() => {
                change({ [SEGMENT_PARAM]: segment === candidate ? null : SEGMENT_VALUES[candidate] });
              }}
            >
              {messages.segmentNames[candidate]}
            </FilterChip>
          ))}
        </div>
        <DateFilter
          label={messages.registeredIn}
          fromLabel={messages.from}
          toLabel={messages.to}
          from={filter.from}
          to={filter.to}
          problem={invalidPeriod ? messages.invalidPeriod : undefined}
          onChange={(from, to) => {
            change({ [FROM_PARAM]: from, [TO_PARAM]: to });
          }}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="m-0 text-[13px] text-muted-foreground">
          {customers.isSuccess && messages.counter(rows.length)}
        </p>
        <Field className="flex-row! items-center gap-2">
          <FieldLabel className="font-medium whitespace-nowrap text-muted-foreground">{messages.order}</FieldLabel>
          <FieldSelect
            className="w-auto text-[13px]"
            value={byOrders ? MOST_ORDERS : ''}
            onChange={(event) => {
              change({ [ORDER_PARAM]: event.target.value });
            }}
          >
            <option value="">{messages.orderNewest}</option>
            <option value={MOST_ORDERS}>{messages.orderMostOrders}</option>
          </FieldSelect>
        </Field>
      </div>
      {customers.isPending && !invalidPeriod && <ListSkeleton />}
      {customers.isError && read.length === 0 && (
        <div role="alert">
          <p>{esAdmin.loadError}</p>
          <button type="button" className="btn" onClick={() => void customers.refetch()}>
            {esAdmin.retry}
          </button>
        </div>
      )}
      {customers.isPlaceholderData && rows.length === 0 && <ListSkeleton />}
      {customers.isSuccess && !customers.isPlaceholderData && rows.length === 0 && <ListEmpty filtered={filtered}>{filtered ? messages.emptyFiltered : messages.empty}</ListEmpty>}
      {rows.length > 0 && (
        <ListDetailRows aria-label={messages.title}>
          {rows.map((customer) => (
            <CustomerRow
              key={customer.id}
              customer={customer}
              open={customer.id === open}
              search={changedParams(params, { [SEARCH_PARAM]: search.next, [OPEN_PARAM]: customer.id }).toString()}
              onOpen={search.onOpen}
            />
          ))}
        </ListDetailRows>
      )}
      {isFetchNextPageError && <p role="alert">{esAdmin.loadError}</p>}
      {hasNextPage && !customers.isPlaceholderData && (pagesRead >= PAGES_READ || isFetchNextPageError) && (
        <>
          <p className="m-0 text-[13px] text-muted-foreground">{messages.onlyNewest(read.length)}</p>
          <button
            type="button"
            className="btn btn-secondary show-more-btn"
            disabled={customers.isFetchingNextPage}
            onClick={() => void fetchNextPage()}
          >
            {customers.isFetchingNextPage ? esAdmin.loading : esAdmin.showMore}
          </button>
        </>
      )}
    </>
  );

  const close = () => {
    setParams(changedParams(params, { [OPEN_PARAM]: null }), { preventScrollReset: true });
  };
  return (
    <>
      {open === null && <title>{`${messages.title} | ${esAdmin.title}`}</title>}
      <ListDetail
        selected={open}
        onClose={close}
        detailLabel={messages.card}
        list={list}
        detail={
          open === null ? (
            <EmptyState picture={<LazyChibi mood="idle" pose="guide" className="block size-20" />} title={messages.chooseOne}>
              {messages.chooseOneHint}
            </EmptyState>
          ) : (
            <CustomerCard
              key={open}
              customerId={open}
              listSearch={`?${params.toString()}`}
              back={
                <Button variant="ghost" className="self-start min-[1024px]:hidden" onClick={close}>
                  <ArrowLeft aria-hidden="true" />
                  {messages.back}
                </Button>
              }
            />
          )
        }
      />
    </>
  );
}

interface CustomerRowProps {
  customer: CustomerSummary;
  open: boolean;
  search: string;
  onOpen: (event: MouseEvent) => void;
}

function CustomerRow({ customer, open, search, onOpen }: CustomerRowProps) {
  return (
    <ListDetailRow rowKey={customer.id} open={open} to={{ search }} onOpen={onOpen}>
      <Initials name={customer.name} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-semibold">{customer.name}</span>
        <span className="truncate text-[13px] text-muted-foreground">{customer.email}</span>
      </span>
      <span className="flex shrink-0 flex-col items-end text-right">
        <span className="text-[13px] font-semibold tabular-nums">{messages.orders(customer.orders)}</span>
        <span className="text-xs text-muted-foreground">{messages.since(formatDate(customer.registeredAt))}</span>
      </span>
    </ListDetailRow>
  );
}
