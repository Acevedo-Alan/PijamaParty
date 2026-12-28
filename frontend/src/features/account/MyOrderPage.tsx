import { useQuery } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { focusPage } from '../../components/focusPage.ts';
import { es } from '../../i18n/es.ts';
import { formatDateTime } from '../../i18n/formatDate.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import { whatsAppUrl } from '../help/storeContact.ts';
import { useStoreContact } from '../help/useStoreContact.ts';
import { WhatsAppGlyph } from '../help/WhatsAppGlyph.tsx';
import { isPaid } from '../orders/OrderConfirmation.tsx';
import { OrderAmounts, OrderItems } from '../orders/OrderItemsAndAmounts.tsx';
import { OrderStatusBadge } from '../orders/OrderStatusBadge.tsx';
import type { Customer } from './accountApi.ts';
import { ORDERS_PATH } from './AccountLink.tsx';
import { CopyValue } from './CopyValue.tsx';
import { Group } from './Group.tsx';
import { CORREO_TRACKING_URL, fetchMyOrder, myOrderKey, type MyOrder, type MyOrderAddress } from './myOrdersApi.ts';
import { OrderHelp } from './OrderHelp.tsx';
import { OrderNext, PayLink } from './OrderNext.tsx';
import { useOrderProductSlugs } from './orderProducts.ts';
import { CutTimeline, Timeline } from './OrderTimeline.tsx';
import { Reorder } from './Reorder.tsx';
import { ToSignIn } from './ToSignIn.tsx';
import { TrackingNumber } from './TrackingNumber.tsx';
import { useCurrentOrders, type CurrentOrder } from './useCurrentOrders.ts';
import { useCustomer } from './useCustomer.ts';
import './account.css';
import './accountHome.css';
import './myOrder.css';

const messages = es.account.orders;

/** "San Martín 1234, piso 3, depto. B". */
function streetLine(address: MyOrderAddress): string {
  const parts = [`${address.street} ${address.number}`];
  if (address.floor !== null) {
    parts.push(es.checkout.floorPart(address.floor));
  }
  if (address.apartment !== null) {
    parts.push(es.checkout.apartmentPart(address.apartment));
  }
  return parts.join(', ');
}

/** T-E7-151: WhatsApp with the request written; the terms of a return stay in its policy, linked in the help. */
function ReturnRequest({ number }: { number: number }) {
  const whatsApp = useStoreContact().whatsAppNumber;
  if (whatsApp === undefined) {
    return null;
  }
  return (
    <a
      className="btn btn-secondary my-order-return"
      href={`${whatsAppUrl(whatsApp)}?text=${encodeURIComponent(messages.returnRequest.message(number))}`}
      target="_blank"
      rel="noopener noreferrer"
    >
      <WhatsAppGlyph />
      {messages.returnRequest.action}
    </a>
  );
}

/** "Estado del pedido" (T-E7-151): its badge, its thread, what it means and what the customer can do now. */
function StateSection({ order, current }: { order: MyOrder; current: CurrentOrder }) {
  const { status, state } = current;
  const paid = isPaid(status);
  return (
    <Group.Section title={messages.stateTitle}>
      <Group.Card>
        <div className="group-row order-card-body">
          <p className="order-card-status">
            <OrderStatusBadge state={state} />
          </p>
          {isPaid(status) && <Timeline status={status} />}
          {state.group === 'expired' && <CutTimeline label={state.label} />}
          <OrderNext number={order.number} current={current} items={order.items} />
          {(status === 'PAID' || status === 'PREPARING') && (
            <p className="order-card-note">{messages.noShipmentYet}</p>
          )}
          {(paid || state.action === 'reorder') && (
            <Reorder items={order.items} secondary={state.action !== 'reorder'}>
              {status === 'DELIVERED' && <ReturnRequest number={order.number} />}
            </Reorder>
          )}
        </div>
      </Group.Card>
    </Group.Section>
  );
}

/** "Envío": only once there is a number to follow (T-E7-64, T-E7-151). */
function Shipment({ number }: { number: string }) {
  return (
    <Group.Section title={messages.shipment}>
      <Group.Card>
        <Group.Field label={messages.trackingNumber}>
          <TrackingNumber number={number} />
        </Group.Field>
        <Group.ActionLink to={CORREO_TRACKING_URL} target="_blank" rel="noopener noreferrer" icon="external">
          {messages.trackAtCorreo}
        </Group.ActionLink>
      </Group.Card>
      <Group.Footnote>{messages.trackingHint}</Group.Footnote>
    </Group.Section>
  );
}

function Items({ order }: { order: MyOrder }) {
  const slugs = useOrderProductSlugs(order.items);
  const items = order.items.map((item) => {
    const slug = slugs.get(item.sku);
    return slug === undefined ? item : { ...item, href: `/producto/${slug}` };
  });
  return (
    <Group.Section title={messages.items}>
      <Group.Card>
        <div className="group-row my-order-items">
          <OrderItems items={items} />
        </div>
      </Group.Card>
    </Group.Section>
  );
}

/** The amounts, where it goes and how it is paid, in one card, then the help. */
function Aside({ order, paid }: { order: MyOrder; paid: boolean }) {
  const { address } = order;
  return (
    <div className="my-order-aside">
      <Group.Section title={messages.summary}>
        <Group.Card>
          <div className="group-row my-order-items">
            <OrderAmounts {...order} />
          </div>
          <Group.Field label={messages.address}>
            <span className="my-order-address">
              <span>{streetLine(address)}</span>
              <span>{`${address.city}, ${es.provinces[address.province]} (${address.postalCode})`}</span>
            </span>
          </Group.Field>
          {/* T-E4-19: "Pagado con" only once paid; before, the means chosen, which nobody has collected with. */}
          <Group.Field label={messages.paymentMethod}>
            {paid ? messages.paidWith[order.paymentProvider] : es.faq.summary.methods[order.paymentProvider]}
          </Group.Field>
        </Group.Card>
      </Group.Section>
      <OrderHelp number={order.number} paid={paid} />
    </div>
  );
}

/** T-E7-151: the API does not send the order's own contact, so these are the account's, and are named so. */
function OrderData({ order, customer }: { order: MyOrder; customer: Customer }) {
  return (
    <Group.Section title={messages.data.title}>
      <Group.Card>
        <Group.Field label={messages.data.number}>
          <CopyValue value={`#${String(order.number)}`} action={messages.data.copy} label={messages.data.copyNumber} />
        </Group.Field>
        <Group.Field label={messages.data.placed}>{formatDateTime(order.createdAt)}</Group.Field>
        <Group.Field label={messages.data.email}>{customer.email}</Group.Field>
        {customer.phone !== null && <Group.Field label={messages.data.phone}>{customer.phone}</Group.Field>}
      </Group.Card>
    </Group.Section>
  );
}

function MyOrderView({ order, customer }: { order: MyOrder; customer: Customer }) {
  const current = useCurrentOrders([order])(order);
  const { state, status, payable } = current;

  // The heading came after the page (WCAG 2.4.3): whoever moved here gets the focus on it, unless it is already
  // somewhere else.
  useEffect(() => {
    if (document.activeElement?.tagName === 'MAIN') {
      focusPage();
    }
  }, []);

  return (
    <>
      <title>{messages.pageTitle(order.number)}</title>
      <h1>{es.tracking.title(order.number)}</h1>
      <div className="my-order-layout">
        <div className="my-order-main">
          <StateSection order={order} current={current} />
          {order.shipmentTrackingNumber !== null && <Shipment number={order.shipmentTrackingNumber} />}
          <Items order={order} />
        </div>
        <Aside order={order} paid={isPaid(status)} />
        <div className="my-order-data">
          <OrderData order={order} customer={customer} />
        </div>
      </div>
      {state.action === 'pay' && payable !== null && (
        <div className="my-order-pay-bar">
          <span className="my-order-pay-total">{formatMoney(order.totalCents)}</span>
          <PayLink number={order.number} className="btn" />
        </div>
      )}
    </>
  );
}

/** The page's shape while the order is read: nothing moves much when it arrives. */
function Skeleton() {
  return (
    <div className="my-order-skeleton">
      <p className="visually-hidden" role="status">
        {messages.loadingOrder}
      </p>
      <span className="my-order-bone is-title" aria-hidden="true" />
      <div className="my-order-layout" aria-hidden="true">
        <span className="my-order-bone my-order-main" />
        <span className="my-order-bone my-order-aside" />
      </div>
    </div>
  );
}

function Problem({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <h1>{title}</h1>
      <p>{children}</p>
    </>
  );
}

/**
 * UC-22 (T-E4-07): one of the signed-in customer's orders at /cuenta/pedidos/:orderId. T-E7-151: what happens with it
 * and its products first; its amounts, address and help beside them on a computer. Another customer's order and one
 * that does not exist are the same answer.
 */
export function MyOrderPage() {
  const { orderId = '' } = useParams();
  const customer = useCustomer();
  const order = useQuery({
    queryKey: myOrderKey(orderId),
    queryFn: ({ signal }) => fetchMyOrder(orderId, signal),
    enabled: customer !== undefined && customer !== null,
  });

  if (customer === null || order.data?.status === 'signedOut') {
    return <ToSignIn />;
  }

  return (
    <div className="account-page my-order">
      <Link to={ORDERS_PATH} className="my-order-back" aria-label={messages.back}>
        <span aria-hidden="true">‹</span> {messages.backShort}
      </Link>
      {order.isPending && <Skeleton />}
      {order.isError && order.data === undefined && (
        <div className="address-load-error" role="alert">
          <p>{messages.loadOrderError}</p>
          <button type="button" className="btn" onClick={() => void order.refetch()}>
            {messages.retry}
          </button>
        </div>
      )}
      {order.data?.status === 'notFound' && (
        <Problem title={messages.notFoundTitle}>{messages.notFoundBody}</Problem>
      )}
      {order.data?.status === 'found' && customer !== undefined && (
        <MyOrderView order={order.data.order} customer={customer} />
      )}
    </div>
  );
}
