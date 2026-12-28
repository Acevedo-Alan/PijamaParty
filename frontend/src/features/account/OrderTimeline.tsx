import { es } from '../../i18n/es.ts';
import { PAID_STEPS, type PaidStatus } from '../orders/OrderConfirmation.tsx';
import { accountIcons } from './accountIcons.tsx';

const messages = es.account.orders;

/**
 * The timeline of a paid order (T-E7-64, T-E7-127): its four steps on a sewn thread (T-E7-150), the reached ones
 * filled, in rose on the way and green once delivered. A step has its check once it is done: all the reached ones but
 * "Preparando" while it lasts. The steps are text; the drawing only helps.
 */
export function Timeline({ status }: { status: PaidStatus }) {
  const step = PAID_STEPS.indexOf(status) + 1;
  return (
    <div className={status === 'DELIVERED' ? 'order-progress is-delivered' : 'order-progress'}>
      <ol className="order-timeline" aria-label={es.tracking.paid.progress}>
        {PAID_STEPS.map((each, index) => (
          <li
            key={each}
            className={index < step ? 'is-reached' : undefined}
            aria-current={index === step - 1 ? 'step' : undefined}
          >
            <span className="order-timeline-mark" aria-hidden="true">
              {index < step - 1 || (index === step - 1 && status !== 'PREPARING') ? accountIcons.check : null}
            </span>
            {messages.steps[each]}
            {index < step - 1 && <span className="visually-hidden"> ({messages.stepDone})</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** T-E7-151: an order not paid in time: the thread ends, cut, at "Pago". */
export function CutTimeline({ label }: { label: string }) {
  return (
    <div className="order-progress is-cut">
      <ol className="order-timeline" aria-label={es.tracking.paid.progress}>
        <li aria-current="step">
          <span className="order-timeline-mark" aria-hidden="true">
            {accountIcons.cross}
          </span>
          {messages.stepPayment}
          <span className="order-timeline-label">{label}</span>
        </li>
      </ol>
    </div>
  );
}
