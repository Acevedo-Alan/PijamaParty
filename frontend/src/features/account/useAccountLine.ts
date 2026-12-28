import { es } from '../../i18n/es.ts';
import { useCurrentOrders } from './useCurrentOrders.ts';
import { useMyOrders } from './useMyOrders.ts';

/**
 * T-E7-152: one line about the customer's orders for the phone menu, only from what the store already read: nothing is
 * asked for it. The newest order under way, or else the newest one if it was delivered; without either, "Mi cuenta".
 */
export function useAccountLine(): string {
  const orders = useMyOrders(false).data?.pages.flatMap((page) => page?.orders ?? []);
  const currentOf = useCurrentOrders(orders, false);
  const known = orders?.map((order) => ({ number: order.number, state: currentOf(order).state })) ?? [];
  const shown =
    known.find(({ state }) => state.action === 'pay') ??
    known.find(({ state }) => state.group === 'ongoing') ??
    known.slice(0, 1).find(({ state }) => state.group === 'delivered');
  return shown === undefined ? es.account.myAccountLink : es.account.orderLine(shown.number, shown.state.label);
}
