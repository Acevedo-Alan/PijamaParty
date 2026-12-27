import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { es } from '../../i18n/es.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import { usePaymentProviders } from '../checkout/useCheckout.ts';
import { FAQ_PATH } from './FaqLink.tsx';
import { paymentMethodNames } from './paymentMethods.ts';
import { useKeepClearOfWhatsApp } from './useKeepClearOfWhatsApp.ts';
import { useShippingRates } from './useShippingRates.ts';
import './help.css';

const messages = es.faq.summary;

const TRUCK = (
  <>
    <path d="M3 6h11v11H3zM14 10h4l3 3v4h-7z" />
    <circle cx="7.5" cy="18" r="1.5" />
    <circle cx="17.5" cy="18" r="1.5" />
  </>
);
const CARD = <path d="M3 6h18v12H3zM3 10h18M7 14.5h4" />;
const BACK = <path d="M8.5 5 4.5 9l4 4M4.5 9H14a5 5 0 0 1 0 10H8" />;
const PIN = (
  <>
    <path d="M12 21c4.5-4.6 6.5-7.8 6.5-11a6.5 6.5 0 0 0-13 0c0 3.2 2 6.4 6.5 11z" />
    <circle cx="12" cy="10" r="2.3" />
  </>
);
const GIFT = <path d="M4 11h16v9H4zM3 7.5h18V11H3zM12 7.5V20M12 7.5C10 3.5 6 4 7.5 7.5M12 7.5C14 3.5 18 4 16.5 7.5" />;

/** The days stay on one line: a narrow screen breaks after the place, never inside "3 a 7 días hábiles". */
function withDaysTogether(time: string): string {
  const [place = '', days = ''] = time.split(' · ');
  return `${place}\u00a0· ${days.replaceAll(' ', '\u00a0')}`;
}

interface BenefitProps {
  icon: ReactNode;
  title: string;
  /** Holds the place of what is still loading, unseen and unread, so the ones after it do not move. */
  waiting?: boolean;
  children?: ReactNode;
}

function Benefit({ icon, title, waiting = false, children }: BenefitProps) {
  return (
    <li className={waiting ? 'trust-badge waiting' : 'trust-badge'}>
      <span className="trust-badge-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24">{icon}</svg>
      </span>
      <div>
        <p className="trust-badge-title">{title}</p>
        {children}
      </div>
    </li>
  );
}

interface PurchaseInfoSummaryProps {
  /** A product nobody can buy now says nothing of when it would arrive. */
  soldOut?: boolean;
}

/**
 * RNF-31.6 (T-E5-12) as the benefits under the product's photos (E7 D-12, T-E7-135): the carrier with the delivery
 * times, the payment methods enabled now, the right of withdrawal and the tracking, then a link to the FAQ. The free
 * shipping only when the store has a threshold, last, since it is known after the rest. What could not be read is left
 * out.
 */
export function PurchaseInfoSummary({ soldOut = false }: PurchaseInfoSummaryProps) {
  const threshold = useShippingRates().data?.freeShippingThresholdCents ?? null;
  const payment = usePaymentProviders();
  const providers = payment.data ?? (payment.isPending ? (['MERCADOPAGO'] as const) : []);
  // T-E7-95: on a phone the icons span the width, so the floating WhatsApp button steps aside while they pass under it.
  const [badges, setBadges] = useState<HTMLUListElement | null>(null);
  useKeepClearOfWhatsApp(badges, { phonesOnly: true });
  return (
    <section className="purchase-info" aria-label={messages.label}>
      <ul ref={setBadges} className="trust-badges">
        {!soldOut && (
          <Benefit icon={TRUCK} title={messages.carrier}>
            <ul className="trust-badge-times">
              {messages.deliveryTimes.map((time) => (
                <li key={time}>{withDaysTogether(time)}</li>
              ))}
            </ul>
            <p>{messages.deliverySince}</p>
          </Benefit>
        )}
        {providers.length > 0 && (
          <Benefit icon={CARD} title={messages.payWith(paymentMethodNames(providers, (each) => messages.methods[each]))} waiting={payment.isPending}>
            {providers.includes('MERCADOPAGO') && <p>{messages.paySafety}</p>}
          </Benefit>
        )}
        <Benefit icon={BACK} title={messages.withdrawal}>
          <p>{messages.withdrawalFree}</p>
        </Benefit>
        <Benefit icon={PIN} title={messages.tracking}>
          <p>{messages.trackingText}</p>
        </Benefit>
        {threshold !== null && <Benefit icon={GIFT} title={messages.freeFrom(formatMoney(threshold))} />}
      </ul>
      <Link to={FAQ_PATH}>
        {messages.link}
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12h13M13 6.5l5.5 5.5-5.5 5.5" />
        </svg>
      </Link>
    </section>
  );
}
