import { describe, expect, it } from 'vitest';
import { isClosed, ORDER_TONE, shownTone, STOCK_TONE } from './statusTone.ts';

describe('statusTone', () => {
  it('given the states of an order, when toned, then paid is good, to pay is waiting and expired or cancelled is off', () => {
    expect(ORDER_TONE).toEqual({
      AWAITING_PAYMENT: 'wait',
      PAID: 'good',
      PREPARING: 'wait',
      SHIPPED: 'good',
      DELIVERED: 'good',
      EXPIRED: 'off',
      CANCELLED: 'off',
    });
    expect(isClosed('EXPIRED')).toBe(true);
    expect(isClosed('PAID')).toBe(false);
  });

  it('given stock and what is hidden, when toned, then none is bad, little waits and hidden is off', () => {
    expect(STOCK_TONE).toEqual({ OUT: 'bad', LOW: 'wait', OK: 'good' });
    expect(shownTone(true)).toBe('good');
    expect(shownTone(false)).toBe('off');
  });
});
