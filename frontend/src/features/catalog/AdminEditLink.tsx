import { Link } from 'react-router';
import { es } from '../../i18n/es.ts';
import { useMaybeAdminSession } from '../admin/useMaybeAdminSession.ts';

/**
 * T-E8-27 (UC-03): "Editar producto", shown only to an administrator signed in to the back office, which opens the
 * product's form there.
 */
export function AdminEditLink({ productId }: { productId: string }) {
  const signedIn = useMaybeAdminSession();

  if (!signedIn) {
    return null;
  }
  return (
    <p className="pdp-admin-edit">
      <Link to={`/admin/productos/${productId}`} className="btn">
        {es.product.adminEdit}
      </Link>
    </p>
  );
}
