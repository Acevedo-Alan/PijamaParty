import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { es } from '../../i18n/es.ts';
import { formatTime } from '../../i18n/formatDate.ts';
import { orderIcons } from './orderIcons.tsx';
import { trackedOrderKey } from './useTrackedOrder.ts';

/** Once the time is up the order is read again, a few times, until the server says it can no longer be paid. */
const CHECK_EVERY_MS = 10_000;
const CHECKS = 3;

/** The time left until that instant, read again every second. */
function useTimeLeft(until: Date): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, []);
  return until.getTime() - now;
}

/** Minutes and seconds, e.g. "09:05". */
function clock(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

/**
 * T-E7-149: how long the products stay reserved, counted from the instant the server gave. Only what is seen: whether
 * the order can be paid is always the server's word, so a device whose clock is wrong never blocks a payment; it reads
 * the time of day instead. Screen readers hear the minutes, not every second.
 */
export function ReservationNotice({ token, expiresAt }: { token: string; expiresAt: Date }) {
  const queryClient = useQueryClient();
  const left = useTimeLeft(expiresAt);
  const over = left <= 0;
  const [startedOver] = useState(over);

  useEffect(() => {
    if (!over || startedOver) {
      return undefined;
    }
    let checks = 0;
    const check = () => {
      // Never while a card is being charged: the page would take the form, and its answer, from the buyer.
      if (queryClient.isMutating() > 0) {
        return;
      }
      checks += 1;
      void queryClient.invalidateQueries({ queryKey: trackedOrderKey(token) });
      if (checks === CHECKS) {
        clearInterval(timer);
      }
    };
    const timer = setInterval(check, CHECK_EVERY_MS);
    check();
    return () => {
      clearInterval(timer);
    };
  }, [over, startedOver, queryClient, token]);

  return (
    <div className="tracking-reservation">
      {orderIcons.clock}
      {over ? (
        <p>{es.tracking.reservedUntil(formatTime(expiresAt))}</p>
      ) : (
        <div>
          <p aria-hidden="true">
            {es.tracking.reservedFor} <strong className="tracking-countdown">{clock(left)}</strong>
          </p>
          <p className="visually-hidden" aria-live="polite">
            {es.tracking.reservedForMinutes(Math.ceil(left / 60_000))}
          </p>
        </div>
      )}
    </div>
  );
}
