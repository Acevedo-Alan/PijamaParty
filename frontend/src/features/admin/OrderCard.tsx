import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Image as ImageIcon, MessageCircle } from 'lucide-react';
import { useId, useRef, useState, type ReactNode, type SubmitEvent } from 'react';
import { StatusBadge } from '../../components/ui/StatusBadge.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card, CardTitle } from '../../components/ui/Card.tsx';
import { cn } from '../../components/ui/cn.ts';
import { Field, FieldInput, FieldLabel } from '../../components/ui/Field.tsx';
import { Menu, MenuItem, MenuLink, MenuSeparator } from '../../components/ui/Menu.tsx';
import { ListSkeleton } from '../../components/ui/Skeleton.tsx';
import { es } from '../../i18n/es.ts';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { formatDateTime, formatDayMonth, storeDay } from '../../i18n/formatDate.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import { mailLink, whatsAppLink } from './contactLinks.ts';
import { CopyButton } from './CopyButton.tsx';
import { Feedback, type Notice } from './Feedback.tsx';
import type { ListReturn, ProfileReturn } from './listReturn.ts';
import {
  changeOrderStatus,
  correctTrackingNumber,
  fetchOrder,
  hasPackingSlip,
  type AdminOrder,
  type OrderAlert,
  type OrderPayment,
  type OrderStatus,
  type StatusChange,
} from './ordersApi.ts';
import { ORDER_TONE, PAYMENT_TONE } from './statusTone.ts';
import { useLineCovers, useStepDates, type StepDates } from './useOrderDetails.ts';

const messages = esAdmin.orderDetail;

type SettableStatus = keyof typeof messages.actions;

function isSettable(status: OrderStatus): status is SettableStatus {
  return status in messages.actions;
}

function provinceName(province: string): string {
  return province in es.provinces ? es.provinces[province as keyof typeof es.provinces] : province;
}

interface OpenOrderProps {
  orderId: string;
  /** h1 on its own page, h2 beside the list. */
  heading: 'h1' | 'h2';
  /** The way back its packing slip carries, so it returns here with the list's filters. */
  slipState: ListReturn | ProfileReturn;
}

/** UC-18: the open order, beside the list (T-E8-46) or on its own page: read, and read again after each change. */
export function OpenOrder({ orderId, heading, slipState }: OpenOrderProps) {
  const queryClient = useQueryClient();
  const order = useQuery({
    queryKey: ['admin', 'orders', 'detail', orderId],
    queryFn: ({ signal }) => fetchOrder(orderId, signal),
  });

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] });
  }

  return (
    <>
      {order.isPending && <ListSkeleton rows={3} />}
      {order.isError && (
        <div role="alert">
          <p>{esAdmin.loadError}</p>
          <button type="button" className="btn" onClick={() => void order.refetch()}>
            {esAdmin.retry}
          </button>
        </div>
      )}
      {order.data?.status === 'notFound' && <p>{messages.notFound}</p>}
      {order.data?.status === 'found' && (
        <OrderView order={order.data.order} heading={heading} slipState={slipState} onChanged={refresh} />
      )}
    </>
  );
}

interface OrderProps {
  order: AdminOrder;
  /** Reads the order again after a change, or when it changed under the administrator's eyes. */
  onChanged: () => Promise<unknown>;
}

function alertText(alert: OrderAlert, order: AdminOrder): string {
  switch (alert) {
    case 'WITHDRAWAL_REQUESTED':
      return messages.alerts.WITHDRAWAL_REQUESTED(order.withdrawal?.code ?? '', order.withdrawal?.outOfTerm === true);
    case 'CHARGED_BACK':
    case 'DUPLICATE_PAYMENT':
    case 'AMOUNT_MISMATCH':
    case 'PAYMENT_REFUNDED':
    case 'PAYMENT_PARTIALLY_REFUNDED':
    case 'PAID_AFTER_CLOSING':
      return messages.alerts[alert];
    case 'BUYER_EMAIL_FAILED':
    case 'BUYER_EMAIL_BOUNCED':
      return messages.alerts[alert](order.buyer.phone);
  }
}

function OrderView({ order, heading, slipState, onChanged }: OrderProps & Pick<OpenOrderProps, 'heading' | 'slipState'>) {
  return (
    <div className="@container flex min-w-0 flex-col gap-3">
      <title>{`${messages.title(order.number)} · ${esAdmin.title}`}</title>
      <Header order={order} heading={heading} slipState={slipState} onChanged={onChanged} />
      {order.alerts.map((alert) => (
        <p key={alert} className="order-alert" role="alert">
          {alertText(alert, order)}
        </p>
      ))}
      <div className="grid items-start gap-3 @[560px]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex min-w-0 flex-col gap-3">
          <Items order={order} />
          {order.payments.length > 0 && <Payments payments={order.payments} />}
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <Buyer order={order} />
          <Shipment order={order} onChanged={onChanged} />
        </div>
      </div>
    </div>
  );
}

/** Which form a change needs before it is sent (UC-18). */
type Asking = 'SHIPPED' | 'CANCELLED' | null;

/**
 * The order's number, status, date and total, the one action that moves it on, and the rest under "⋯". Shipping asks
 * for the tracking number; cancelling asks to confirm and, for a paid or preparing order, whether the stock goes back
 * (UC-18). Below, its history.
 */
function Header({ order, heading: Heading, slipState, onChanged }: OrderProps & Pick<OpenOrderProps, 'heading' | 'slipState'>) {
  const titleId = useId();
  const card = useRef<HTMLElement>(null);
  const [asking, setAsking] = useState<Asking>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [saving, setSaving] = useState(false);
  const next = order.nextStatuses.filter(isSettable);
  const main = next.find((status) => status !== 'CANCELLED');
  const canCancel = next.includes('CANCELLED');
  const slip = hasPackingSlip(order.status);

  async function send(change: StatusChange) {
    setNotice(null);
    setSaving(true);
    try {
      const answer = await changeOrderStatus(order.id, change);
      if (answer.status === 'changed') {
        setAsking(null);
        setNotice({ kind: 'ok', text: messages.changed(es.tracking.statuses[answer.orderStatus]) });
        await onChanged();
      } else if (answer.status === 'stale' || answer.status === 'notFound') {
        setAsking(null);
        setNotice({ kind: 'error', text: messages.stale });
        await onChanged();
      } else {
        setNotice({ kind: 'error', text: messages.problems[answer.problem] });
      }
    } catch {
      setNotice({ kind: 'error', text: esAdmin.actionError });
    } finally {
      setSaving(false);
    }
  }

  function choose(to: SettableStatus) {
    setNotice(null);
    if (to === 'SHIPPED' || to === 'CANCELLED') {
      setAsking(to);
    } else {
      void send({ from: order.status, to });
    }
  }

  function keep() {
    setAsking(null);
    setNotice(null);
    window.requestAnimationFrame(() => card.current?.querySelector<HTMLElement>('[data-actions] button')?.focus());
  }

  const form = { order, saving, onSend: (change: StatusChange) => void send(change), onProblem: setNotice, onKeep: keep };
  return (
    <Card ref={card} aria-labelledby={titleId} className="gap-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Heading id={titleId} className="order-title m-0 leading-tight">
              {messages.title(order.number)}
            </Heading>
            <StatusBadge tone={ORDER_TONE[order.status]}>{es.tracking.statuses[order.status]}</StatusBadge>
          </div>
          <p className="m-0 mt-1 text-[13px] text-muted-foreground">
            {messages.placedAt(formatDateTime(order.createdAt))} ·{' '}
            <strong className="text-foreground tabular-nums">{formatMoney(order.totalCents)}</strong>
          </p>
        </div>
        {asking === null && (main !== undefined || canCancel || slip) && (
          <div data-actions="" role="group" aria-label={messages.changeTo} className="flex items-center gap-1">
            {main !== undefined && (
              <Button
                variant="primary"
                disabled={saving}
                onClick={() => {
                  choose(main);
                }}
              >
                {messages.actions[main]}
              </Button>
            )}
            {(canCancel || slip) && (
              <Menu label={messages.more}>
                {slip && (
                  <MenuLink to={`/admin/pedidos/${order.id}/remito`} state={slipState}>
                    {esAdmin.packingSlip.print}
                  </MenuLink>
                )}
                {slip && canCancel && <MenuSeparator />}
                {canCancel && (
                  <MenuItem
                    danger
                    movesFocus
                    disabled={saving}
                    onSelect={() => {
                      choose('CANCELLED');
                    }}
                  >
                    {messages.actions.CANCELLED}
                  </MenuItem>
                )}
              </Menu>
            )}
          </div>
        )}
      </div>
      {asking === 'SHIPPED' && <ShipForm {...form} />}
      {asking === 'CANCELLED' && <CancelForm {...form} />}
      <Feedback notice={notice} />
      <History order={order} />
    </Card>
  );
}

interface ChangeFormProps {
  order: AdminOrder;
  saving: boolean;
  onSend: (change: StatusChange) => void;
  onProblem: (notice: Notice) => void;
  onKeep: () => void;
}

const FORM = 'flex flex-col gap-3 rounded-lg border border-border bg-background p-3';

function ShipForm({ order, saving, onSend, onProblem, onKeep }: ChangeFormProps) {
  const [trackingNumber, setTrackingNumber] = useState('');

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (trackingNumber.trim() === '') {
      onProblem({ kind: 'error', text: messages.problems.MISSING_TRACKING_NUMBER });
      return;
    }
    onSend({ from: order.status, to: 'SHIPPED', shipmentTrackingNumber: trackingNumber });
  }

  return (
    <form className={FORM} onSubmit={submit} noValidate>
      <Field className="max-w-sm">
        <FieldLabel>{messages.shipmentLabel}</FieldLabel>
        <FieldInput
          ref={focusOnce}
          value={trackingNumber}
          maxLength={60}
          autoComplete="off"
          onChange={(event) => {
            setTrackingNumber(event.target.value);
          }}
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={saving}>
          {messages.ship}
        </Button>
        <Button disabled={saving} onClick={onKeep}>
          {messages.keep}
        </Button>
      </div>
    </form>
  );
}

function CancelForm({ order, saving, onSend, onProblem, onKeep }: ChangeFormProps) {
  const name = useId();
  const [restock, setRestock] = useState<boolean | null>(null);
  const decidesStock = order.status === 'PAID' || order.status === 'PREPARING';

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!decidesStock) {
      onSend({ from: order.status, to: 'CANCELLED' });
    } else if (restock === null) {
      onProblem({ kind: 'error', text: messages.problems.RESTOCK_DECISION_REQUIRED });
    } else {
      onSend({ from: order.status, to: 'CANCELLED', restock });
    }
  }

  return (
    <form className={FORM} onSubmit={submit} noValidate>
      {decidesStock && (
        <fieldset className="m-0 border-0 p-0">
          <legend className="p-0 text-sm font-semibold">{messages.restockQuestion}</legend>
          {[true, false].map((value) => (
            <label key={String(value)} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
              <input
                type="radio"
                name={name}
                ref={value ? focusOnce : undefined}
                checked={restock === value}
                onChange={() => {
                  setRestock(value);
                }}
              />
              {value ? messages.restockYes : messages.restockNo}
            </label>
          ))}
        </fieldset>
      )}
      <div className="flex flex-wrap gap-2">
        <Button ref={decidesStock ? undefined : focusOnce} type="submit" variant="danger" disabled={saving}>
          {messages.confirmCancel}
        </Button>
        <Button disabled={saving} onClick={onKeep}>
          {messages.keep}
        </Button>
      </div>
    </form>
  );
}

/** A form just opened takes the focus; as a ref, it runs once, when the control arrives. */
function focusOnce(element: HTMLElement | null) {
  element?.focus();
}

const STEPS = ['AWAITING_PAYMENT', 'PAID', 'PREPARING', 'SHIPPED', 'DELIVERED'] as const satisfies readonly OrderStatus[];

/**
 * How long an unpaid order holds its stock (UC-16), set when it is placed and never moved. Its last change would not
 * do as the day it expired: linking it to an account later is a change too.
 */
const RESERVATION_MS = 30 * 60 * 1000;

/**
 * What happened to the order, step by step, each with its date when there is one: the order keeps when it was placed
 * and delivered, "Actividad" when it was prepared and shipped, and nothing the back office reads says when it was paid.
 * An order that ended without a sale has one line instead.
 */
function History({ order }: { order: AdminOrder }) {
  const recorded = useStepDates(order);
  if (order.status === 'EXPIRED' || order.status === 'CANCELLED') {
    const expired = formatDayMonthOf(new Date(order.createdAt.getTime() + RESERVATION_MS));
    return (
      <p className="m-0 rounded-md bg-muted px-3 py-2 text-[13px] text-muted-foreground">
        {order.status === 'CANCELLED'
          ? messages.cancelled(recorded.CANCELLED === undefined ? null : formatDayMonthOf(recorded.CANCELLED))
          : order.alerts.includes('PAID_AFTER_CLOSING')
            ? messages.expiredOn(expired)
            : messages.expiredUnpaid(expired)}
      </p>
    );
  }
  const dates: StepDates = { ...recorded, AWAITING_PAYMENT: order.createdAt };
  if (order.deliveredAt !== null) {
    dates.DELIVERED = order.deliveredAt;
  }
  const reached = STEPS.findIndex((step) => step === order.status);
  return (
    <ol aria-label={messages.history} className="m-0 grid list-none grid-cols-5 p-0 pt-1">
      {STEPS.map((step, index) => {
        const done = index <= reached;
        const date = dates[step];
        return (
          <li
            key={step}
            {...(index === reached ? { 'aria-current': 'step' } : {})}
            className="relative flex min-w-0 flex-col items-center gap-1 text-center"
          >
            {index > 0 && (
              <span
                aria-hidden="true"
                className={cn('absolute top-[5px] right-1/2 h-0.5 w-full', done ? 'bg-primary' : 'bg-border')}
              />
            )}
            <span
              aria-hidden="true"
              className={cn('z-[1] size-3 rounded-full border-2', done ? 'border-primary bg-primary' : 'border-input bg-card')}
            />
            <span className={cn('text-[11px] leading-tight @[420px]:text-xs', index === reached ? 'font-bold' : done ? 'font-medium' : 'text-muted-foreground')}>
              {messages.steps[step]}
              {!done && <span className="visually-hidden">{messages.stepPending}</span>}
            </span>
            {done && date !== undefined && (
              <time dateTime={date.toISOString()} title={formatDateTime(date)} className="text-[11px] text-muted-foreground">
                {formatDayMonthOf(date)}
              </time>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** The store's day of an instant, as "15 oct". */
function formatDayMonthOf(date: Date): string {
  return formatDayMonth(storeDay(date));
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const titleId = useId();
  return (
    <Card aria-labelledby={titleId} className="gap-2 p-4 [overflow-wrap:anywhere]">
      <CardTitle id={titleId}>
        {title}
      </CardTitle>
      {children}
    </Card>
  );
}

function Items({ order }: { order: AdminOrder }) {
  const covers = useLineCovers(order.lines.map((line) => line.sku));
  return (
    <Section title={messages.items}>
      <ul className="m-0 list-none p-0">
        {order.lines.map((line, index) => {
          const cover = covers.get(line.sku);
          return (
            <li key={index} className="flex items-center gap-3 border-b border-border py-2">
              <span
                aria-hidden="true"
                className="inline-flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted text-muted-foreground"
              >
                {cover === undefined ? (
                  <ImageIcon className="size-5" />
                ) : (
                  <img src={cover} alt="" width={44} height={44} loading="lazy" decoding="async" className="size-full object-cover" />
                )}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <strong className="text-sm leading-snug">{line.productName}</strong>
                <span className="text-[13px] text-muted-foreground">
                  {messages.lineDetail(line.color, line.size, line.quantity, formatMoney(line.unitPriceCents))}
                </span>
              </span>
              <span className="shrink-0 text-sm font-semibold tabular-nums">{formatMoney(line.amountCents)}</span>
            </li>
          );
        })}
      </ul>
      <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm [&>dd]:m-0 [&>dd]:text-right [&>dd]:tabular-nums">
        <dt>{es.tracking.subtotal}</dt>
        <dd>{formatMoney(order.subtotalCents)}</dd>
        {order.discountCents > 0 && (
          <>
            <dt>{order.couponCode === null ? es.tracking.discount : es.tracking.discountWith(order.couponCode)}</dt>
            <dd>−{formatMoney(order.discountCents)}</dd>
          </>
        )}
        <dt>{es.tracking.shipping}</dt>
        <dd>{order.shippingCents === 0 ? es.tracking.free : formatMoney(order.shippingCents)}</dd>
        <dt className="font-bold">{es.tracking.total}</dt>
        <dd className="font-bold">{formatMoney(order.totalCents)}</dd>
      </dl>
      <p className="m-0 text-[13px] text-muted-foreground">{messages.payment(order.paymentProvider)}</p>
    </Section>
  );
}

/** T-E3-40: each attempt with its date, its time and, when it was rejected, why. */
function Payments({ payments }: { payments: OrderPayment[] }) {
  return (
    <Section title={messages.payments.title}>
      <ol className="m-0 list-none p-0">
        {payments.map((payment, index) => (
          <li key={index} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border py-2 text-sm last:border-b-0">
            <StatusBadge tone={PAYMENT_TONE[payment.status]}>{messages.payments.statuses[payment.status]}</StatusBadge>
            {payment.status === 'REJECTED' && (
              <span>
                {payment.rejection === null ? messages.payments.unknownReason : messages.payments.rejections[payment.rejection]}
              </span>
            )}
            <span className="ml-auto text-[13px] text-muted-foreground tabular-nums">
              {payment.amountCents !== null && `${formatMoney(payment.amountCents)} · `}
              <time dateTime={payment.at.toISOString()}>{formatDateTime(payment.at)}</time>
            </span>
          </li>
        ))}
      </ol>
    </Section>
  );
}

function Buyer({ order: { buyer, number } }: { order: AdminOrder }) {
  const whatsApp = whatsAppLink(buyer.phone, messages.whatsAppText(number));
  return (
    <Section title={messages.buyer}>
      <div className="text-sm">
        <p className="m-0 font-semibold">{buyer.name}</p>
        <p className="m-0 text-muted-foreground">{messages.nationalId(buyer.nationalId)}</p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-2 text-sm">
        <a href={`tel:${buyer.phone}`}>{buyer.phone}</a>
        <span className="flex items-center">
          {whatsApp !== null && (
            <Button asChild variant="ghost" size="sm" className="max-[639px]:min-h-11">
              <a href={whatsApp} target="_blank" rel="noopener noreferrer">
                <MessageCircle aria-hidden="true" />
                {messages.whatsApp}
              </a>
            </Button>
          )}
          <CopyButton text={buyer.phone} label={messages.copyPhone} iconOnly />
        </span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-2 text-sm">
        <a href={mailLink(buyer.email)} className="min-w-0">
          {buyer.email}
        </a>
        <CopyButton text={buyer.email} label={messages.copyEmail} iconOnly />
      </div>
    </Section>
  );
}

function Shipment({ order, onChanged }: OrderProps) {
  const { address, buyer } = order;
  const floorAndApartment = messages.floorAndApartment(address.floor, address.apartment);
  const street = `${address.street} ${address.number}${floorAndApartment === '' ? '' : `, ${floorAndApartment}`}`;
  const city = `${address.postalCode} ${address.city}, ${provinceName(address.province)}`;
  return (
    <Section title={messages.address}>
      <div className="text-sm">
        <p className="m-0">{street}</p>
        <p className="m-0">{city}</p>
      </div>
      <div className="flex flex-wrap">
        <CopyButton text={[buyer.name, street, city].join('\n')} label={messages.copyAddress} showLabel />
      </div>
      {order.status === 'SHIPPED' ? (
        <TrackingNumberForm order={order} onChanged={onChanged} />
      ) : (
        order.shipmentTrackingNumber !== null && (
          <div className="flex flex-wrap items-center justify-between gap-x-2 text-sm">
            <span>
              {messages.shipment}: <strong>{order.shipmentTrackingNumber}</strong>
            </span>
            <CopyButton text={order.shipmentTrackingNumber} label={messages.copyShipment} iconOnly />
          </div>
        )
      )}
    </Section>
  );
}

/** While the order is shipped, its tracking number can be corrected (UC-18). */
function TrackingNumberForm({ order, onChanged }: OrderProps) {
  const [value, setValue] = useState(order.shipmentTrackingNumber ?? '');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    setSaving(true);
    try {
      const answer = await correctTrackingNumber(order.id, value);
      if (answer.status === 'corrected') {
        setValue(answer.shipmentTrackingNumber);
        setNotice({ kind: 'ok', text: messages.correctedShipment });
        await onChanged();
      } else if (answer.status === 'invalid') {
        setNotice({ kind: 'error', text: messages.problems.INVALID_TRACKING_NUMBER });
      } else {
        setNotice({ kind: 'error', text: messages.stale });
        await onChanged();
      }
    } catch {
      setNotice({ kind: 'error', text: esAdmin.actionError });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="flex flex-col gap-2" onSubmit={(event) => void submit(event)} noValidate>
      <Field>
        <FieldLabel>{messages.shipment}</FieldLabel>
        <FieldInput
          value={value}
          maxLength={60}
          autoComplete="off"
          onChange={(event) => {
            setValue(event.target.value);
          }}
        />
      </Field>
      <div className="flex flex-wrap items-center gap-1">
        <Button type="submit" size="sm" className="max-[639px]:min-h-11" disabled={saving}>
          {messages.correctShipment}
        </Button>
        {order.shipmentTrackingNumber !== null && (
          <CopyButton text={order.shipmentTrackingNumber} label={messages.copyShipment} iconOnly />
        )}
      </div>
      <Feedback notice={notice} />
    </form>
  );
}

