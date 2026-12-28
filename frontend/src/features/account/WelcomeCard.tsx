import { Chibi } from '../../components/chibi/Chibi.tsx';
import { FloralDivider } from '../../components/FloralDivider.tsx';
import { OrnateCard } from '../../components/OrnateCard.tsx';
import { es } from '../../i18n/es.ts';
import type { MyOrderSummary } from './myOrdersApi.ts';
import { usePendingPayment } from './usePendingPayment.ts';

const messages = es.account.summary.welcome;

/** By the browser's own clock (T-E7-150): night from 20 to 6, afternoon from 13. */
export function partOfDay(hour: number): 'morning' | 'afternoon' | 'night' {
  if (hour >= 20 || hour < 6) {
    return 'night';
  }
  return hour < 13 ? 'morning' : 'afternoon';
}

/** What the last order is doing, in the store's voice; its real status is in its card, under this. */
function useOrderLine(newest: MyOrderSummary | null | undefined): string {
  const payment = usePendingPayment(newest ?? undefined);
  if (newest === undefined) {
    return es.account.summary.intro;
  }
  if (newest === null) {
    return messages.noOrders;
  }
  return messages.order[payment.state === 'over' ? 'EXPIRED' : newest.status](newest.number);
}

function Sky({ night }: { night: boolean }) {
  return (
    <span className="account-welcome-sky" aria-hidden="true">
      {night ? (
        <>
          <span className="account-welcome-moon" />
          <span className="account-welcome-star" />
          <span className="account-welcome-star" />
          <span className="account-welcome-star" />
        </>
      ) : (
        <>
          <span className="account-welcome-sun" />
          <span className="account-welcome-cloud" />
          <span className="account-welcome-cloud" />
        </>
      )}
    </span>
  );
}

/**
 * T-E7-127, T-E7-150: the summary's welcome: the greeting and the sky of the customer's hour, and what its last order
 * is doing. `newest` is undefined until the orders are read and null without any: then the chibi sleeps.
 */
export function WelcomeCard({ name, newest }: { name: string | undefined; newest: MyOrderSummary | null | undefined }) {
  const part = partOfDay(new Date().getHours());
  const line = useOrderLine(newest);
  return (
    <OrnateCard className={part === 'night' ? 'account-welcome is-night' : 'account-welcome'}>
      <Sky night={part === 'night'} />
      <Chibi mood={newest === null ? 'asleep' : 'idle'} pose="register" className="account-welcome-chibi" />
      <div className="account-welcome-text">
        <h1>{name === undefined ? es.account.myAccountLink : messages.greeting[part](name)}</h1>
        <FloralDivider />
        <p className="account-intro">{line}</p>
      </div>
    </OrnateCard>
  );
}
