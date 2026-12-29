import { useInfiniteQuery } from '@tanstack/react-query';
import { Mail, MessageCircle, ShoppingBag } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { Link } from 'react-router';
import { LazyChibi } from '../../components/chibi/LazyChibi.tsx';
import { StatusBadge } from '../../components/ui/StatusBadge.tsx';
import { Badge } from '../../components/ui/Badge.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card.tsx';
import { cn } from '../../components/ui/cn.ts';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { ListSkeleton } from '../../components/ui/Skeleton.tsx';
import { es } from '../../i18n/es.ts';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { formatDate, formatDateTime } from '../../i18n/formatDate.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import { ORDER_TONE } from './statusTone.ts';
import { mailLink, whatsAppLink } from './contactLinks.ts';
import { CopyButton } from './CopyButton.tsx';
import { initialsOf } from './customerSegments.ts';
import {
  fetchCustomerProfile,
  type CustomerAddress,
  type CustomerOrder,
  type CustomerProfile,
} from './customersApi.ts';
import { listReturn, profileReturn, type ProfileReturn } from './listReturn.ts';
import { rise } from './rise.ts';
import { formatNumber } from '../../i18n/formatNumber.ts';

const messages = esAdmin.customerProfile;
const CUSTOMER_LIST = '/admin/clientes';
/** The 24 jurisdictions by constant; an unknown one shows as it came. */
const PROVINCES: Partial<Record<string, string>> = es.provinces;

/**
 * UC-34 (T-E8-11, T-E8-44): the open customer of "Clientes", read-only: who it is and how to reach it, the purchase
 * figures, the orders (20 at a time), the contact and the addresses. Opening it is recorded in "Actividad" by the
 * server, so it is not read again just because the window got the focus back; loading more orders is not recorded.
 */
export function CustomerCard({ customerId, listSearch, back }: { customerId: string; listSearch: string; back: ReactNode }) {
  const profile = useInfiniteQuery({
    queryKey: ['admin', 'customers', 'profile', customerId],
    queryFn: ({ pageParam, signal }) => fetchCustomerProfile(customerId, pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: (last, _pages, page) =>
      last.status === 'found' && last.profile.hasMoreOrders ? page + 1 : undefined,
    refetchOnWindowFocus: false,
  });
  const first = profile.data?.pages[0];
  const orders = profile.data?.pages.flatMap((page) => (page.status === 'found' ? page.profile.orders : [])) ?? [];

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {back}
      {profile.isPending && <ListSkeleton rows={3} />}
      {profile.isError && first === undefined && (
        <div role="alert">
          <p>{esAdmin.loadError}</p>
          <button type="button" className="btn" onClick={() => void profile.refetch()}>
            {esAdmin.retry}
          </button>
        </div>
      )}
      {first?.status === 'notFound' && (
        <>
          <title>{`${esAdmin.customers} | ${esAdmin.title}`}</title>
          <EmptyState picture={<LazyChibi mood="puzzled" pose="search" className="block size-20" />} title={messages.notFound} />
        </>
      )}
      {first?.status === 'found' && (
        <ProfileView customer={first.profile} orders={orders} listSearch={listSearch}>
          {profile.isFetchNextPageError && <p role="alert">{esAdmin.loadError}</p>}
          {profile.hasNextPage && (
            <button
              type="button"
              className="btn btn-secondary show-more-btn"
              disabled={profile.isFetchingNextPage}
              onClick={() => void profile.fetchNextPage()}
            >
              {profile.isFetchingNextPage ? esAdmin.loading : esAdmin.showMore}
            </button>
          )}
        </ProfileView>
      )}
    </div>
  );
}

interface ProfileViewProps {
  customer: CustomerProfile;
  orders: CustomerOrder[];
  /** The filters of "Clientes", for the way back from an order opened here. */
  listSearch: string;
  /** What follows the orders: "Ver más" and its error. */
  children: ReactNode;
}

function ProfileView({ customer, orders, listSearch, children }: ProfileViewProps) {
  // An order opened here returns here, with the filtered list beside it (UC-18, UC-34).
  const orderState = profileReturn(`${CUSTOMER_LIST}/${customer.id}`, listReturn(listSearch));
  const whatsApp = customer.phone === null ? null : whatsAppLink(customer.phone, messages.whatsAppText);
  return (
    <>
      <title>{`${customer.name} | ${esAdmin.title}`}</title>
      <Card aria-label={customer.name}>
        <div className="flex min-w-0 items-center gap-3">
          <Initials name={customer.name} className="size-12 text-base" />
          <div className="min-w-0">
            <h2 className="m-0 text-xl leading-tight font-bold">{customer.name}</h2>
            <p className="m-0 text-[13px] text-muted-foreground">{messages.since(formatDate(customer.registeredAt))}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {whatsApp !== null && (
            <Button asChild size="sm" className="max-[639px]:min-h-11">
              <a href={whatsApp} target="_blank" rel="noopener noreferrer">
                <MessageCircle aria-hidden="true" />
                {messages.writeWhatsApp}
              </a>
            </Button>
          )}
          <CopyButton text={customer.email} label={messages.copyEmail} showLabel />
          {customer.orderCount > 0 && (
            <Button asChild size="sm" className="max-[639px]:min-h-11">
              <Link to={{ pathname: '/admin/pedidos', search: new URLSearchParams({ buscar: customer.email }).toString() }}>
                <ShoppingBag aria-hidden="true" />
                {messages.allOrders}
              </Link>
            </Button>
          )}
        </div>
      </Card>
      <Figures customer={customer} />
      <Orders customer={customer} orders={orders} orderState={orderState}>
        {children}
      </Orders>
      <div className="grid items-start gap-4 min-[1280px]:grid-cols-2">
        <Contact customer={customer} />
        <Addresses addresses={customer.addresses} />
      </div>
    </>
  );
}

/** A customer's initials in a circle; decorative, since the name is beside it. */
export function Initials({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-accent in-aria-[current=true]:bg-card text-[13px] font-bold text-accent-foreground',
        className,
      )}
    >
      {initialsOf(name)}
    </span>
  );
}

/** The figure of a block, the largest thing in it (D-E8-12). */
function Figure({
  label,
  value,
  detail,
  muted = false,
}: {
  label: string;
  value: string;
  detail?: string;
  muted?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          'm-0 text-xl leading-tight font-bold whitespace-nowrap tabular-nums',
          muted && 'text-muted-foreground',
        )}
      >
        {value}
      </dd>
      {detail !== undefined && <dd className="m-0 text-[13px] text-muted-foreground">{detail}</dd>}
    </div>
  );
}

function Figures({ customer }: { customer: CustomerProfile }) {
  const titleId = useId();
  const none = customer.purchases === 0;
  const { className, style } = rise(0);
  return (
    <Card aria-labelledby={titleId} className={className} style={style}>
      <CardHeader>
        <CardTitle id={titleId}>{messages.figures}</CardTitle>
      </CardHeader>
      <CardContent>
        {/* Side by side only where each figure has room for a whole amount; never split a number. */}
        <dl className="m-0 grid grid-cols-[repeat(auto-fit,minmax(7.5rem,1fr))] gap-4">
          <Figure
            label={messages.purchases}
            value={formatNumber(customer.purchases)}
            detail={messages.ofOrders(customer.orderCount)}
            muted={none}
          />
          <Figure label={messages.spent} value={formatMoney(customer.spentCents)} muted={none} />
          <Figure
            label={messages.averageTicket}
            value={none ? messages.noPurchases : formatMoney(Math.floor(customer.spentCents / customer.purchases))}
            muted={none}
          />
          <Figure
            label={messages.lastPurchase}
            value={customer.lastPurchaseAt === null ? messages.noPurchases : formatDate(customer.lastPurchaseAt)}
            muted={none}
          />
        </dl>
        <p className="m-0 text-[13px] text-muted-foreground">{messages.purchasesHint}</p>
      </CardContent>
    </Card>
  );
}

function Orders({
  customer,
  orders,
  orderState,
  children,
}: {
  customer: CustomerProfile;
  orders: CustomerOrder[];
  orderState: ProfileReturn;
  children: ReactNode;
}) {
  const titleId = useId();
  const { className, style } = rise(1);
  return (
    <section aria-labelledby={titleId} className={cn('flex min-w-0 flex-col gap-3', className)} style={style}>
      <div className="flex items-center gap-2">
        <h2 id={titleId} className="m-0 text-[17px] font-bold">
          {messages.orders}
        </h2>
        <Badge>{formatNumber(customer.orderCount)}</Badge>
      </div>
      {orders.length === 0 ? (
        <EmptyState picture={<LazyChibi mood="asleep" pose="orders" className="block size-20" />} title={messages.noOrders}>{messages.noOrdersHint}</EmptyState>
      ) : (
        <ul className="m-0 list-none rounded-xl border border-border bg-card px-4 py-0 shadow-card">
          {orders.map((order) => (
            <li key={order.id} className="flex flex-wrap items-center gap-x-3 border-b border-border py-1.5 last:border-b-0">
              <Link to={`/admin/pedidos/${order.id}`} state={orderState} className="font-bold text-primary-text">
                {esAdmin.orderList.number(order.number)}
              </Link>
              <span className="text-[13px] text-muted-foreground">{formatDateTime(order.createdAt)}</span>
              <span className="ml-auto flex items-center gap-3">
                <StatusBadge tone={ORDER_TONE[order.status]}>{es.tracking.statuses[order.status]}</StatusBadge>
                <span className="font-bold tabular-nums">{formatMoney(order.totalCents)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {children}
    </section>
  );
}

function Contact({ customer }: { customer: CustomerProfile }) {
  const titleId = useId();
  const { className, style } = rise(2);
  return (
    <Card aria-labelledby={titleId} className={className} style={style}>
      <CardHeader>
        <CardTitle id={titleId}>{messages.contact}</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="m-0 flex flex-col gap-4">
          <div className="flex min-w-0 flex-col gap-1.5">
            <dt className="flex items-center gap-2 text-[13px] text-muted-foreground">
              {messages.email}
              <Badge tone={customer.emailVerified ? 'success' : 'warning'}>
                {customer.emailVerified ? messages.verified : messages.unverified}
              </Badge>
            </dt>
            <dd className="m-0 font-semibold [overflow-wrap:anywhere]">{customer.email}</dd>
            <dd className="m-0 flex flex-wrap gap-2">
              <Button asChild size="sm">
                <a href={mailLink(customer.email)}>
                  <Mail aria-hidden="true" />
                  {messages.writeEmail}
                </a>
              </Button>
            </dd>
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <dt className="text-[13px] text-muted-foreground">{messages.phone}</dt>
            {customer.phone === null ? (
              <dd className="m-0 text-muted-foreground">{messages.noPhone}</dd>
            ) : (
              <>
                <dd className="m-0 font-semibold tabular-nums">{customer.phone}</dd>
                <dd className="m-0 flex flex-wrap gap-2">
                  <CopyButton text={customer.phone} label={messages.copyPhone} />
                </dd>
              </>
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <dt className="text-[13px] text-muted-foreground">{messages.signIn}</dt>
            <dd className="m-0 flex flex-wrap gap-2">
              {customer.providers.length === 0 ? (
                <span>{messages.noProviders}</span>
              ) : (
                customer.providers.map((provider) => <Badge key={provider}>{messages.providers[provider]}</Badge>)
              )}
            </dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}

function AddressLines({ address }: { address: CustomerAddress }) {
  const floorAndApartment = esAdmin.orderDetail.floorAndApartment(address.floor, address.apartment);
  const province = PROVINCES[address.province] ?? address.province;
  return (
    <>
      <span className="font-semibold">
        {`${address.street} ${address.number}`}
        {floorAndApartment !== '' && `, ${floorAndApartment}`}
      </span>
      <span className="text-[13px] text-muted-foreground">
        {messages.cityLine(address.city, province, address.postalCode)}
      </span>
    </>
  );
}

function Addresses({ addresses }: { addresses: CustomerAddress[] }) {
  const titleId = useId();
  const { className, style } = rise(3);
  return (
    <Card aria-labelledby={titleId} className={className} style={style}>
      <CardHeader>
        <CardTitle id={titleId}>{messages.addresses}</CardTitle>
      </CardHeader>
      <CardContent>
        {addresses.length === 0 ? (
          <p className="m-0 text-muted-foreground">{messages.noAddresses}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {addresses.map((address) => (
              <li
                key={address.id}
                className="flex flex-col gap-0.5 border-b border-border py-2.5 first:pt-0 last:border-b-0 last:pb-0 [overflow-wrap:anywhere]"
              >
                {address.primary && (
                  <Badge tone="accent" className="mb-1 self-start">
                    {messages.primary}
                  </Badge>
                )}
                <AddressLines address={address} />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
