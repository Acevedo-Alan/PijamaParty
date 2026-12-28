import { useState } from 'react';
import { es } from '../../i18n/es.ts';

interface CopyValueProps {
  value: string;
  /** What the button says, and its whole name when the text alone does not say what it copies. */
  action: string;
  label?: string;
}

/** A value with its button to copy it: the parcel's number (T-E4-07) and the order's (T-E7-151). */
export function CopyValue({ value, action, label }: CopyValueProps) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      // Without clipboard access the value is still on screen to copy by hand.
    }
  }

  return (
    <span className="my-order-tracking-number">
      <span>{value}</span>
      <button
        type="button"
        className="group-inline-button"
        aria-live="polite"
        aria-label={copied ? undefined : label}
        onClick={() => void copy()}
      >
        {copied ? es.account.orders.copied : action}
      </button>
    </span>
  );
}
