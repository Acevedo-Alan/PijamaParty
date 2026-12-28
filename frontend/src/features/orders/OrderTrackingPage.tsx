import { useEffect, useId, useRef, useState, type SyntheticEvent } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { AlertBox } from '../../components/AlertBox.tsx';
import { FloralDivider } from '../../components/FloralDivider.tsx';
import { NightLoader } from '../../components/NightLoader.tsx';
import { OrnateCard } from '../../components/OrnateCard.tsx';
import { capitalizeWords } from '../../i18n/capitalizeWords.ts';
import { es } from '../../i18n/es.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import { useIsMyOrder } from '../account/useIsMyOrder.ts';
import { trackPurchase } from '../analytics/checkoutEvents.ts';
import { useCartPanel } from '../cart/CartPanelContext.tsx';
import { displayColor, displayProductName } from '../catalog/displayText.ts';
import { sizeText } from '../catalog/sizeText.ts';
import { SummaryAmounts, SummaryLine, SummarySheet } from '../checkout/SummarySheet.tsx';
import { CardPanel, PayFeedback } from './CardPanel.tsx';
import { DeliveryBlock, isPaid, OrderClosing, OrderProgress, OrderWhatsApp, PaidHeader } from './OrderConfirmation.tsx';
import { orderIcons } from './orderIcons.tsx';
import { orderState } from './orderState.ts';
import { OrderStatusBadge } from './OrderStatusBadge.tsx';
import type { EmailCorrectionAnswer, OrderStatus, RetryAnswer, TrackedOrder } from './orderTrackingApi.ts';
import { PurchaseSteps } from './PurchaseSteps.tsx';
import { goToPayment } from './redirect.ts';
import { ReservationNotice } from './ReservationNotice.tsx';
import { useCorrectEmail, useRetryPayment, useTrackedOrder } from './useTrackedOrder.ts';
import './orders.css';

/** Why the last tap on "Pagar" did not leave the store; nothing while it works or after a redirect. */
function payProblem(answer: RetryAnswer | undefined, failed: boolean): string | null {
  if (failed) {
    return es.tracking.payError;
  }
  if (answer?.status === 'providerUnavailable') {
    return es.tracking.providerUnavailable;
  }
  if (answer?.status === 'tooManyAttempts') {
    return es.tracking.tooManyAttempts;
  }
  return null;
}

/**
 * What the router state tells the tracking page: an approved return from the payment provider (T-E3-11), or a
 * MercadoPago order just placed, whose card form opens at once (T-E3-29).
 */
export interface TrackingState {
  paymentApproved?: boolean;
  payOnSite?: boolean;
}

function payOnSiteState(state: unknown): boolean {
  return typeof state === 'object' && state !== null && (state as Partial<TrackingState>).payOnSite === true;
}

/** How long the page waits for the webhook after an approved return before showing "Pagar" again. */
export const CONFIRMING_FOR_MS = 120_000;

function approvedReturn(state: unknown): boolean {
  return typeof state === 'object' && state !== null && (state as Partial<TrackingState>).paymentApproved === true;
}

/** True from an approved return until 2 minutes later; a reload drops the router state and with it this. */
function useConfirmingPayment(): boolean {
  const approved = approvedReturn(useLocation().state);
  const [confirming, setConfirming] = useState(approved);
  useEffect(() => {
    if (!approved) {
      return;
    }
    const timer = setTimeout(() => {
      setConfirming(false);
    }, CONFIRMING_FOR_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [approved]);
  return confirming;
}

/**
 * UC-14: an order awaiting payment can be paid again while its stock is reserved: with MercadoPago, on this page with
 * the card form (T-E3-29), open at once after the checkout; with MODO, at its checkout. Right after an approved return
 * it says the payment is being confirmed instead.
 */
function PaymentPanel({
  token,
  order,
  confirming,
  inReview,
  onInReview,
}: {
  token: string;
  order: TrackedOrder;
  confirming: boolean;
  inReview: boolean;
  onInReview: () => void;
}) {
  const retry = useRetryPayment(token);
  const location = useLocation();
  const [onSite, setOnSite] = useState(() => payOnSiteState(location.state));

  function pay() {
    retry.mutate(undefined, {
      onSuccess: (answer) => {
        if (answer.status === 'opened') {
          goToPayment(answer.paymentUrl);
        } else if (answer.status === 'onSite') {
          setOnSite(true);
        }
      },
    });
  }

  if (order.status === 'EXPIRED') {
    return <ReservationOver />;
  }
  if (order.status !== 'AWAITING_PAYMENT') {
    return null;
  }
  if (confirming) {
    return (
      <OrnateCard className="checkout-card tracking-card">
        <h2>{es.tracking.confirmingTitle}</h2>
        <PayFeedback mood="waiting">
          <p className="tracking-note tracking-confirming" role="status">
            {es.tracking.confirmingPayment}
          </p>
        </PayFeedback>
      </OrnateCard>
    );
  }
  // A payment in review keeps its message: the reservation's end says nothing about it.
  if (!order.canRetryPayment && !inReview) {
    return <ReservationOver />;
  }
  return (
    <>
      {!inReview && <ReservationNotice token={token} expiresAt={order.reservationExpiresAt} />}
      {onSite ? (
        <CardPanel
          token={token}
          order={order}
          onInReview={onInReview}
        />
      ) : (
        <OrnateCard className="checkout-card tracking-card">
          <h2>{es.tracking.payTitle}</h2>
          <p className="tracking-note">{es.tracking.payHint}</p>
          <div className="checkout-bar tracking-pay">
            <span className="checkout-bar-total">{formatMoney(order.totalCents)}</span>
            <button type="button" className="btn" disabled={retry.isPending} onClick={pay}>
              {retry.isPending ? es.tracking.paying : es.tracking.pay}
            </button>
          </div>
          <AlertBox message={payProblem(retry.data, retry.isError)} />
        </OrnateCard>
      )}
    </>
  );
}

/** T-E7-149: the products are no longer kept: what happened and the way back to the cart. */
function ReservationOver() {
  const panel = useCartPanel();
  return (
    <OrnateCard className="checkout-card tracking-card">
      <h2>{es.tracking.reservationOverTitle}</h2>
      <p className="tracking-note">{es.tracking.reservationOver}</p>
      <button type="button" className="btn tracking-back-to-cart" aria-haspopup="dialog" onClick={panel.open}>
        {es.tracking.backToCart}
      </button>
    </OrnateCard>
  );
}

/** Why the email was not saved; nothing while it works, after it is saved or when the order is read again. */
function emailProblem(answer: EmailCorrectionAnswer | undefined, failed: boolean): string | null {
  if (failed) {
    return es.tracking.emailCorrection.error;
  }
  if (answer?.status === 'invalidEmail') {
    return es.tracking.emailCorrection.invalid;
  }
  if (answer?.status === 'tooManyAttempts') {
    return es.tracking.emailCorrection.tooManyAttempts;
  }
  return null;
}

/** The statuses that close an order: its email is no longer corrected (UC-17). */
const CLOSED: ReadonlySet<OrderStatus> = new Set(['CANCELLED', 'EXPIRED']);

/**
 * UC-17 (T-E3-23): the buyer corrects a misspelled email. The page never shows the order's email, since the link can
 * be forwarded, so the field starts empty; on a paid order the confirmation is sent again to the new one.
 */
function EmailCorrection({ token, order, payable }: { token: string; order: TrackedOrder; payable: boolean }) {
  const correction = useCorrectEmail(token);
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [saved, setSaved] = useState<{ email: string; resent: boolean } | null>(null);
  const id = useId();
  const errorId = useId();
  const questionId = useId();
  const paid = isPaid(order.status);
  const inputRef = useRef<HTMLInputElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const problem = emailProblem(correction.data, correction.isError);

  // WCAG 2.4.3: opening the form puts focus in its field; closing it, after saving, returns it to the button.
  useEffect(() => {
    if (open) {
      wasOpen.current = true;
      inputRef.current?.focus();
    } else if (wasOpen.current) {
      wasOpen.current = false;
      openRef.current?.focus();
    }
  }, [open]);

  function save(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const typed = email.trim();
    correction.mutate(typed, {
      onSuccess: (answer) => {
        if (answer.status === 'corrected') {
          setSaved({ email: typed, resent: answer.confirmationResent });
          setOpen(false);
          setEmail('');
        }
      },
    });
  }

  if (CLOSED.has(order.status)) {
    return null;
  }
  return (
    <section className="tracking-email">
      <p className="tracking-email-saved" role="status">
        {saved !== null &&
          (saved.resent
            ? es.tracking.emailCorrection.resent(saved.email)
            : es.tracking.emailCorrection.savedForLater(saved.email))}
      </p>
      {open ? (
        <form className="tracking-email-form" onSubmit={save} noValidate>
          <label htmlFor={id}>{es.tracking.emailCorrection.label}</label>
          <input
            ref={inputRef}
            id={id}
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            maxLength={254}
            required
            aria-invalid={problem !== null}
            aria-describedby={errorId}
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
            }}
          />
          <button type="submit" className="btn" disabled={correction.isPending || email.trim() === ''}>
            {correction.isPending ? es.tracking.emailCorrection.saving : es.tracking.emailCorrection.save}
          </button>
          <div id={errorId}>
            <AlertBox message={problem} />
          </div>
        </form>
      ) : (
        <p>
          {paid ? es.tracking.emailCorrection.sent : payable ? es.tracking.emailCorrection.willSend : null}{' '}
          <span id={questionId}>
            {paid || payable ? es.tracking.emailCorrection.question : es.tracking.emailCorrection.mistyped}
          </span>{' '}
          <button
            ref={openRef}
            type="button"
            className="link-btn"
            aria-describedby={questionId}
            onClick={() => {
              setOpen(true);
              setSaved(null);
              correction.reset();
            }}
          >
            {es.tracking.emailCorrection.open}
          </button>
        </p>
      )}
    </section>
  );
}

/** RNF-25: purchase once the order is paid, also when it becomes paid while the page polls. */
function usePurchaseEvent(order: TrackedOrder) {
  const paid = isPaid(order.status);
  useEffect(() => {
    if (paid) {
      trackPurchase({
        number: order.number,
        items: order.items.map(({ sku, productName, size, color, unitPriceCents, quantity }) => ({
          sku,
          name: productName,
          size,
          color,
          unitPriceCents,
          quantity,
        })),
        totalCents: order.totalCents,
        shippingCents: order.shippingCents,
        couponCode: order.couponCode,
      });
    }
    // Once per order: the mark in trackPurchase, not these dependencies, keeps it from repeating.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order.number, paid]);
}

/**
 * One column on a phone; from 900 px the order and what can be done with it on the left, the summary on the right
 * (E7). The name and the city show capitalized, as the buyer may have typed them in lowercase. A paid order is also
 * the purchase's confirmation (T-E7-44): the thanks, its progress and its delivery. T-E7-149: the summary is the
 * checkout's, folded over the payment on a phone.
 */
function TrackedOrderView({ token, order, confirming }: { token: string; order: TrackedOrder; confirming: boolean }) {
  usePurchaseEvent(order);
  const { status } = order;
  const paid = isPaid(status);
  // A payment in review or being confirmed keeps the order awaiting it, whatever the reservation says.
  const [inReview, setInReview] = useState(false);
  const awaited = order.canRetryPayment || confirming || inReview;
  const state = orderState(status, awaited ? 'on' : 'over');
  const payable = status === 'AWAITING_PAYMENT' && (order.canRetryPayment || confirming);
  const keptInOrders = useIsMyOrder(order.number, payable);
  return (
    <div className="tracking-layout">
      <title>{es.account.orders.pageTitle(order.number)}</title>
      <div className="tracking-head">
        {isPaid(status) ? (
          <PaidHeader order={order} status={status} />
        ) : (
          <>
            <p className="tracking-greeting">{es.tracking.greeting(capitalizeWords(order.buyerFirstName))}</p>
            <h1>{es.tracking.title(order.number)}</h1>
            <FloralDivider />
            <OrderStatusBadge state={state} />
          </>
        )}
        {payable && <PurchaseSteps />}
      </div>
      <div className="tracking-main">
        {isPaid(status) && <OrderProgress status={status} />}
        <PaymentPanel
          token={token}
          order={order}
          confirming={confirming}
          inReview={inReview}
          onInReview={() => {
            setInReview(true);
          }}
        />
        {order.shipmentTrackingNumber !== null && (
          <dl className="tracking-shipment">
            <dt>{es.tracking.shipment}</dt>
            <dd>{order.shipmentTrackingNumber}</dd>
          </dl>
        )}
        {isPaid(status) && <DeliveryBlock order={order} status={status} />}
      </div>
      <div className="tracking-side">
        <SummarySheet title={es.checkout.summaryTitle} totalCents={order.totalCents}>
          <ul className="checkout-summary-items">
            {order.items.map((item, index) => (
              <SummaryLine
                key={index}
                name={displayProductName(item.productName)}
                image={item.image}
                photoAlt={es.cart.photoAlt(displayProductName(item.productName), displayColor(item.color))}
                detail={es.checkout.itemDetail(displayColor(item.color), sizeText(item.size))}
                quantity={item.quantity}
                amountCents={item.lineTotalCents}
              />
            ))}
          </ul>
          <SummaryAmounts {...order} discountCode={order.couponCode} />
          {!paid && (
            <p className="tracking-ship-to">
              {orderIcons.pin}
              {es.tracking.shipTo(capitalizeWords(order.city), es.provinces[order.province])}
            </p>
          )}
        </SummarySheet>
        {/* T-E7-73: help is offered once the buyer has gone over what was bought */}
        <OrderWhatsApp number={order.number} />
      </div>
      <EmailCorrection token={token} order={order} payable={payable} />
      <OrderClosing paid={paid} keptInOrders={keptInOrders} />
    </div>
  );
}

/** The tracking link at /pedido/:token (UC-14, T-E3-08): the order, its status and, while pending, paying again. */
export function OrderTrackingPage() {
  const { token = '' } = useParams();
  const confirming = useConfirmingPayment();
  const tracked = useTrackedOrder(token, confirming);

  return (
    <main className="wrap tracking">
      {tracked.isPending && <NightLoader className="tracking-note">{es.tracking.loading}</NightLoader>}
      {tracked.isError && (
        <div className="empty-state" role="alert">
          <p>{es.tracking.loadError}</p>
          <button type="button" className="btn" onClick={() => void tracked.refetch()}>
            {es.tracking.retry}
          </button>
        </div>
      )}
      {tracked.data?.status === 'notFound' && (
        <>
          <h1>{es.tracking.notFoundTitle}</h1>
          <p>{es.tracking.notFoundBody}</p>
          <Link to="/">{es.tracking.backToStore}</Link>
        </>
      )}
      {tracked.data?.status === 'found' && (
        <TrackedOrderView token={token} order={tracked.data.order} confirming={confirming} />
      )}
    </main>
  );
}
