import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { Chibi } from "../../components/chibi/Chibi.tsx";
import { FloralDivider } from "../../components/FloralDivider.tsx";
import { OrnateCard } from "../../components/OrnateCard.tsx";
import { capitalizeWords } from "../../i18n/capitalizeWords.ts";
import { es } from "../../i18n/es.ts";
import { ORDERS_PATH } from "../account/AccountLink.tsx";
import { whatsAppUrl } from "../help/storeContact.ts";
import { useStoreContact } from "../help/useStoreContact.ts";
import { WhatsAppGlyph } from "../help/WhatsAppGlyph.tsx";
import { orderIcons } from "./orderIcons.tsx";
import type { OrderStatus, TrackedOrder } from "./orderTrackingApi.ts";
import { PaidCelebration } from "./PaidCelebration.tsx";

/** The states of an order already paid (UC-14, GLOSSARY.md), in the order the order goes through them. */
export const PAID_STEPS = [
  "PAID",
  "PREPARING",
  "SHIPPED",
  "DELIVERED",
] as const satisfies readonly OrderStatus[];

export type PaidStatus = (typeof PAID_STEPS)[number];

/** Paid from PAID on; only the webhook sets it, never the return from the provider (UC-15). */
export function isPaid(status: OrderStatus): status is PaidStatus {
  return (PAID_STEPS as readonly OrderStatus[]).includes(status);
}

/** How long "Copiado" stays on the button. */
const COPIED_FOR_MS = 2000;

/** The copy icon inside the order number's pill: only where the browser lets the page write to the clipboard. */
function CopyNumber({ number }: { number: number }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );

  // The types promise a clipboard, but it is missing outside secure contexts and in some browsers.
  const clipboard = (navigator as Partial<Navigator>).clipboard;
  if (clipboard === undefined) {
    return null;
  }

  function copy() {
    if (clipboard === undefined) {
      return;
    }
    clearTimeout(timer.current);
    clipboard.writeText(`#${String(number)}`).then(
      () => {
        setState("copied");
        timer.current = setTimeout(() => {
          setState("idle");
        }, COPIED_FOR_MS);
      },
      () => {
        setState("failed");
      },
    );
  }

  return (
    <>
      <button
        type="button"
        className={`tracking-copy${state === "copied" ? " is-copied" : ""}`}
        aria-label={
          state === "copied"
            ? es.tracking.paid.copied
            : es.tracking.paid.copyLabel(number)
        }
        onClick={copy}
      >
        {state === "copied" ? (
          <>
            {orderIcons.check}
            <span aria-hidden="true">{es.tracking.paid.copied}</span>
          </>
        ) : (
          orderIcons.copy
        )}
      </button>
      <span className="visually-hidden" role="status">
        {state === "copied"
          ? es.tracking.paid.copied
          : state === "failed"
            ? es.tracking.paid.copyFailed
            : ""}
      </span>
    </>
  );
}

/**
 * T-E7-44: a paid order thanks the buyer; the line under the heading follows the order's state. T-E7-48: the store's
 * chibi celebrates it, with the check as a seal at its side; the check draws itself once (CSS, not under reduced
 * motion). Both are decorative: the heading says it. T-E7-78: the first time this browser sees the order in PAID, stars
 * and moons burst from behind the chibi.
 */
export function PaidHeader({
  order,
  status,
}: {
  order: TrackedOrder;
  status: PaidStatus;
}) {
  return (
    <header className="tracking-paid">
      <div className="tracking-paid-chibi">
        {status === "PAID" && <PaidCelebration number={order.number} />}
        <Chibi mood="success" pose="paid" />
        <svg
          className="tracking-paid-check"
          viewBox="0 0 48 48"
          aria-hidden="true"
        >
          <circle cx="24" cy="24" r="24" />
          <path d="M14 24.5l7 7 13-14" pathLength={1} />
        </svg>
      </div>
      <h1 data-kaomoji={es.kaomoji.paid}>
        {es.tracking.paid.thanks(capitalizeWords(order.buyerFirstName))}
      </h1>
      <p className="tracking-paid-line">{es.tracking.paid.lines[status]}</p>
      <p className="tracking-number">
        <span className="tracking-number-text">
          {es.tracking.title(order.number)}
        </span>
        <CopyNumber number={order.number} />
      </p>
      <FloralDivider />
    </header>
  );
}

/** T-E7-44: the four paid states as steps, drawn like the checkout's (T-E7-38). */
export function OrderProgress({ status }: { status: PaidStatus }) {
  const current = PAID_STEPS.indexOf(status);
  return (
    <ol className="tracking-progress" aria-label={es.tracking.paid.progress}>
      {PAID_STEPS.map((step, index) => {
        const state =
          index < current ? "done" : index === current ? "current" : "later";
        return (
          <li
            key={step}
            className={`tracking-step is-${state}${state === "current" && index < PAID_STEPS.length - 1 ? " is-pulsing" : ""}`}
            aria-current={state === "current" ? "step" : undefined}
          >
            <span className="tracking-step-mark" aria-hidden="true">
              {state === "done" ? (
                <svg viewBox="0 0 16 16">
                  <path d="M3.5 8.5l3 3 6-7" />
                </svg>
              ) : (
                index + 1
              )}
            </span>
            <span className="tracking-step-name">
              {es.tracking.statuses[step]}
            </span>
            {state === "done" && (
              <span className="visually-hidden">{` ${es.tracking.paid.completed}`}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * T-E7-44: where the order goes (city and province only, UC-14) and, until it ships, the FAQ's delivery time.
 * T-E7-73: one line each, after its icon, the carrier, the place and the days in bold.
 */
export function DeliveryBlock({
  order,
  status,
}: {
  order: TrackedOrder;
  status: PaidStatus;
}) {
  const waiting = status === "PAID" || status === "PREPARING";
  const text = es.tracking.paid;
  return (
    <section aria-labelledby="tracking-delivery">
      <OrnateCard className="checkout-card tracking-card">
        <h2 id="tracking-delivery">{text.delivery}</h2>
        <ul className="tracking-delivery-lines">
          <li>
            {orderIcons.truck}
            <span>
              <strong>{text.carrier}</strong> {text.shipsHomeIn}{" "}
              <strong>{`${capitalizeWords(order.city)}, ${es.provinces[order.province]}`}</strong>
            </span>
          </li>
          {waiting && (
            <li>
              {orderIcons.clock}
              <span>
                {text.arrivesIn}{" "}
                <strong>
                  {order.province === "SANTA_FE"
                    ? text.daysInSantaFe
                    : text.daysElsewhere}
                </strong>{" "}
                {text.arrivesSince}
              </span>
            </li>
          )}
        </ul>
      </OrnateCard>
    </section>
  );
}

/**
 * T-E7-44: the chat with the store, its message carrying the order number and nothing about the buyer. T-E7-149: one
 * small line with its icon, quieter than what the page asks to do.
 */
export function OrderWhatsApp({ number }: { number: number }) {
  const whatsApp = useStoreContact().whatsAppNumber;
  if (whatsApp === undefined) {
    return null;
  }
  return (
    <a
      className="tracking-whatsapp"
      href={`${whatsAppUrl(whatsApp)}?text=${encodeURIComponent(es.tracking.whatsAppMessage(number))}`}
      target="_blank"
      rel="noopener noreferrer"
    >
      <WhatsAppGlyph />
      {es.tracking.whatsApp}
    </a>
  );
}

/**
 * The way on: back to the products and, once the order is paid, the store's Instagram (UC-36, T-E7-149). While the
 * order waits for its payment, a customer whose account has it is told where to find it again.
 */
export function OrderClosing({ paid, keptInOrders }: { paid: boolean; keptInOrders: boolean }) {
  const instagram = useStoreContact().instagramUrl;
  return (
    <nav className="tracking-closing" aria-label={es.tracking.closing}>
      <Link to="/">{es.tracking.keepLooking}</Link>
      {keptInOrders && (
        <p className="tracking-note">
          {es.tracking.keptInOrders} <Link to={ORDERS_PATH}>{es.account.orders.title}</Link>.
        </p>
      )}
      {paid && instagram !== undefined && (
        <a href={instagram} target="_blank" rel="noopener noreferrer">
          {es.tracking.instagram}
        </a>
      )}
    </nav>
  );
}
