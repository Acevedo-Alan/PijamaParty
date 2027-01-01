import { lazy, Suspense, useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { AlertBox } from '../../components/AlertBox.tsx';
import { Chibi } from '../../components/chibi/Chibi.tsx';
import { PadlockIcon } from '../../components/LineIcons.tsx';
import { OrnateCard } from '../../components/OrnateCard.tsx';
import { es } from '../../i18n/es.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import type { CardDetails, CardPaymentAnswer } from './cardPaymentApi.ts';
import { OrderWhatsApp } from './OrderConfirmation.tsx';
import type { TrackedOrder } from './orderTrackingApi.ts';
import { reloadPage } from './redirect.ts';
import { useCardFormSettings, usePayWithCard } from './useTrackedOrder.ts';

/** MercadoPago's card form, in a chunk of its own: only a buyer about to pay downloads it (T-E3-29). */
const CardPaymentForm = lazy(() => import('./CardPaymentForm.tsx'));

/** T-E7-149: without the form by then, the page says so and offers to try again. */
export const FORM_LIMIT_MS = 8_000;

/**
 * The form's life: `slow` passed the limit and may still arrive; `failed` broke before it showed; `broken`, after, so
 * it stays in sight with what was typed.
 */
type FormState = 'loading' | 'ready' | 'slow' | 'failed' | 'broken';

/** What the last card sent tells the buyer: a problem in the alert box, or where the payment stands. */
function cardOutcome(
  answer: CardPaymentAnswer | undefined,
  failed: boolean,
  accountEnabled: boolean,
): { problem: string | null; note: string | null } {
  if (failed) {
    return { problem: es.tracking.payError, note: null };
  }
  switch (answer?.status) {
    case 'approved':
      return { problem: null, note: es.tracking.card.approved };
    case 'inProcess':
      return { problem: null, note: es.tracking.card.inProcess };
    case 'rejected':
      // T-E3-44: the MercadoPago account is offered only while the store takes it.
      return {
        problem:
          answer.reason === 'HIGH_RISK' && accountEnabled
            ? es.tracking.card.highRiskWithAccount
            : es.tracking.card.rejections[answer.reason],
        note: null,
      };
    case 'chargeInProgress':
      return { problem: es.tracking.chargeInProgress, note: null };
    case 'providerUnavailable':
      return { problem: es.tracking.providerUnavailable, note: null };
    case 'tooManyAttempts':
      return { problem: es.tracking.tooManyAttempts, note: null };
    default:
      return { problem: null, note: null };
  }
}

/**
 * UC-14 (T-E3-29): the card typed in MercadoPago's form, without leaving the store. A rejected card leaves the form for
 * another one; an approved one reads the order again, which then shows it paid. T-E7-149: on the store's ornate sheet;
 * the form's place is kept from the start, with its fields drawn until MercadoPago's arrive.
 */
export function CardPanel({ token, order, onInReview }: { token: string; order: TrackedOrder; onInReview: () => void }) {
  const settings = useCardFormSettings(true);
  const payment = usePayWithCard(token);
  const [form, setForm] = useState<FormState>('loading');
  // MercadoPago's form is finished once its submit resolves: for another card the page starts a new, empty one.
  const [attempt, setAttempt] = useState(0);
  const titleId = useId();
  const section = useRef<HTMLElement>(null);

  useEffect(() => {
    if (form !== 'loading') {
      return undefined;
    }
    const timer = setTimeout(() => {
      setForm('slow');
    }, FORM_LIMIT_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [form, attempt]);

  function startAgain() {
    setForm('loading');
    setAttempt((count) => count + 1);
  }

  async function send(card: CardDetails) {
    try {
      const answer = await payment.mutateAsync(card);
      if (answer.status === 'inProcess') {
        onInReview();
      }
      if (answer.status === 'approved' || answer.status === 'inProcess') {
        return;
      }
    } catch {
      // Shown below from the mutation's state; the buyer gets a new form to try again.
    }
    startAgain();
  }

  function retry() {
    // MercadoPago's SDK asks for its script once per page: without it, only a new page can bring the form.
    if (!settings.isError && !('MercadoPago' in window)) {
      reloadPage();
      return;
    }
    // The button leaves with the message: the focus stays in the payment.
    section.current?.focus();
    if (settings.isError) {
      void settings.refetch();
    }
    startAgain();
  }

  const { problem, note } = cardOutcome(payment.data, payment.isError, settings.data?.accountEnabled === true);
  // The message of the security review asks to write: the link is right there.
  const asksToWrite = problem !== null && payment.data?.status === 'rejected' && payment.data.reason === 'HIGH_RISK';
  const unavailable = settings.data === null;
  const shown = form === 'ready' || form === 'broken';
  const missing = settings.isError || form === 'slow' || form === 'failed';
  // T-E7-50: the chibi waits while the card is charged or the payment is in process, and is sad on a refusal.
  const charging = payment.isPending;
  const waiting = charging || payment.data?.status === 'inProcess';
  const mood = waiting ? 'waiting' : problem !== null ? 'error' : undefined;
  return (
    <section ref={section} className="tracking-card-payment" aria-labelledby={titleId} tabIndex={-1}>
      <OrnateCard className="checkout-card tracking-card">
        <h2 id={titleId}>{es.tracking.card.title}</h2>
        <p className="checkout-trust tracking-safety">
          <PadlockIcon />
          {es.tracking.card.safety}
        </p>
        {unavailable ? (
          <AlertBox message={es.tracking.card.unavailable} />
        ) : (
          <>
            {(missing || form === 'broken') && (
              <div className="tracking-form-missing">
                <AlertBox message={es.tracking.card.loadError} />
                <button type="button" className="btn" onClick={retry}>
                  {es.tracking.retry}
                </button>
                <OrderWhatsApp number={order.number} />
              </div>
            )}
            {!shown && !missing && (
              <p className="visually-hidden" role="status">
                {es.tracking.card.loading}
              </p>
            )}
            <div className="tracking-form" data-state={missing ? 'missing' : shown ? 'shown' : 'loading'}>
              {!shown && !missing && <FormSkeleton />}
              {settings.data !== undefined && settings.data !== null && (
                // Out of reach until it is ready; it may still arrive after the limit, and then it shows.
                <div className="tracking-form-fields" inert={!shown}>
                  <Suspense fallback={null}>
                    <CardPaymentForm
                      key={attempt}
                      publicKey={settings.data.publicKey}
                      amountCents={order.totalCents}
                      onSubmit={send}
                      onReady={() => {
                        setForm('ready');
                      }}
                      onFailure={() => {
                        setForm((state) => (state === 'ready' || state === 'broken' ? 'broken' : 'failed'));
                      }}
                    />
                  </Suspense>
                </div>
              )}
            </div>
            <PayFeedback mood={mood}>
              {/* One status region, always on the page, so each new text in it is announced (T-E7-50). */}
              <p className="tracking-note" role="status">
                {charging ? es.tracking.card.charging : (note ?? '')}
              </p>
              <AlertBox message={problem} />
              {asksToWrite && <OrderWhatsApp number={order.number} />}
            </PayFeedback>
          </>
        )}
      </OrnateCard>
      {form === 'ready' && !waiting && <PayShortcut section={section} totalCents={order.totalCents} />}
    </section>
  );
}

/** The fields of the card form while it loads, in its place and about its height, so nothing moves; decorative. */
function FormSkeleton() {
  return (
    <div className="tracking-form-skeleton" aria-hidden="true">
      {['number', 'expiry', 'code', 'name', 'document', 'installments', 'pay'].map((field) => (
        <span key={field} className={`is-${field}`} />
      ))}
    </div>
  );
}

/**
 * T-E7-149: a phone's bar with the total and the way back to the form, only while the form is out of sight, so it never
 * covers it. The payment itself is always MercadoPago's own button, inside its form.
 */
function PayShortcut({ section, totalCents }: { section: RefObject<HTMLElement | null>; totalCents: number }) {
  const [away, setAway] = useState(false);
  useEffect(() => {
    const element = section.current;
    if (element === null || typeof IntersectionObserver === 'undefined') {
      return undefined;
    }
    const observer = new IntersectionObserver(([entry]) => {
      setAway(entry !== undefined && !entry.isIntersecting);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [section]);
  if (!away) {
    return null;
  }
  return (
    <div className="checkout-bar tracking-pay-shortcut">
      <span className="checkout-bar-total">{formatMoney(totalCents)}</span>
      <button
        type="button"
        className="btn"
        onClick={() => {
          section.current?.focus({ preventScroll: true });
          section.current?.scrollIntoView();
        }}
      >
        {es.tracking.goToPay}
      </button>
    </div>
  );
}

/**
 * T-E7-50: the message about the payment, with the store's chibi on its left while something is under way: waiting
 * with its little stars, or sad after a refusal. Decorative: the message is what is read. The message keeps its place
 * in the page whether the chibi is there or not, so its live region is never replaced.
 */
export function PayFeedback({ mood, children }: { mood: 'waiting' | 'error' | undefined; children: ReactNode }) {
  return (
    <div className={mood === undefined ? 'tracking-pay-feedback' : 'tracking-pay-feedback has-chibi'}>
      {mood !== undefined && (
        <Chibi mood={mood} pose={mood === 'waiting' ? 'paying' : 'signIn'} className="tracking-pay-chibi" />
      )}
      <div className="tracking-pay-message">{children}</div>
    </div>
  );
}
