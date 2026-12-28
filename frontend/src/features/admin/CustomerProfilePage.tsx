import { Navigate, useLocation, useParams } from 'react-router';
import { listSearchOf } from './listReturn.ts';

/**
 * UC-34 at /admin/clientes/:customerId, the address of a customer before the list and its card shared a page (T-E8-44):
 * the search of the back office, an order's way back and any saved link still lead to that customer, with the filters
 * they carry.
 */
export function CustomerProfilePage() {
  const { customerId = '' } = useParams();
  const { state } = useLocation() as { state: unknown };
  const search = new URLSearchParams(listSearchOf(state));
  search.set('cliente', customerId);
  return <Navigate to={{ pathname: '/admin/clientes', search: search.toString() }} replace />;
}
