import { es } from '../../i18n/es.ts';
import '../checkout/checkout.css';

const STEPS = ['cart', 'details', 'payment', 'done'] as const;
const CURRENT = STEPS.indexOf('payment');

/** Where the buyer is while the order waits for its payment (T-E7-149), drawn as the checkout's steps (T-E7-38). */
export function PurchaseSteps() {
  return (
    <ol className="checkout-steps" aria-label={es.checkout.steps}>
      {STEPS.map((step, index) => (
        <li
          key={step}
          className={index === CURRENT ? 'active' : index < CURRENT ? 'done' : undefined}
          aria-current={index === CURRENT ? 'step' : undefined}
        >
          <span className="checkout-step-mark" aria-hidden="true">
            {index < CURRENT ? (
              <svg viewBox="0 0 24 24">
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            ) : (
              index + 1
            )}
          </span>
          {es.tracking.steps[step]}
          {index < CURRENT && <span className="visually-hidden">, {es.checkout.stepDone}</span>}
        </li>
      ))}
    </ol>
  );
}
