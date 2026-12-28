import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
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

/**
 * T-E7-149: the milliseconds left of a reservation, counted from the instant the server gave. Only what is seen:
 * whether the order can be paid is always the server's word, asked again when the time is up.
 */
export function useReservation(token: string, expiresAt: Date): number {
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

  return left;
}
