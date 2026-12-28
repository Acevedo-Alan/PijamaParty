import { es } from '../../i18n/es.ts';
import { formatTime } from '../../i18n/formatDate.ts';
import { orderIcons } from './orderIcons.tsx';
import { useReservation } from './useReservation.ts';

/** Minutes and seconds, e.g. "09:05". */
function clock(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

/**
 * T-E7-149: how long the products stay reserved. A device whose clock is wrong never blocks a payment; it reads the
 * time of day instead. Screen readers hear the minutes, not every second. Shared with the account's cards (T-E7-150).
 */
export function ReservationNotice({
  token,
  expiresAt,
  className = 'tracking-reservation',
}: {
  token: string;
  expiresAt: Date;
  className?: string;
}) {
  const left = useReservation(token, expiresAt);
  return (
    <div className={className}>
      {orderIcons.clock}
      {left <= 0 ? (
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
