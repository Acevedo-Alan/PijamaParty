import { Link, useParams } from 'react-router';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { useOrderBack } from './listReturn.ts';
import { OpenOrder } from './OrderCard.tsx';

const messages = esAdmin.orderDetail;

/**
 * UC-18 at /admin/pedidos/:orderId: one order on its own page, as the search, a customer's card and the packing slip
 * open it; "Pedidos" shows the same beside its list (T-E8-46).
 */
export function OrderDetailPage() {
  const { orderId = '' } = useParams();
  // The packing slip carries the way back along (the list's filters or the customer's profile), so its way back to the
  // order still returns there.
  const back = useOrderBack('/admin/pedidos');
  return (
    <>
      <Link to={back.to} state={back.state} className="back-link">
        {back.from === 'customer' ? messages.backToCustomer : messages.backToList}
      </Link>
      <OpenOrder orderId={orderId} heading="h1" slipState={back.passOn} />
    </>
  );
}
