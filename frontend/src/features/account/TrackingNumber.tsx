import { useState } from 'react';
import { es } from '../../i18n/es.ts';

const messages = es.account.orders;

/** The parcel's number with "Copiar": Correo Argentino's page does not take it in its address (T-E4-07). */
export function TrackingNumber({ number }: { number: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(number);
      setCopied(true);
    } catch {
      // Without clipboard access the number is still on screen to copy by hand.
    }
  }

  return (
    <span className="my-order-tracking-number">
      <span>{number}</span>
      <button type="button" className="group-inline-button" aria-live="polite" onClick={() => void copy()}>
        {copied ? messages.copied : messages.copy}
      </button>
    </span>
  );
}
