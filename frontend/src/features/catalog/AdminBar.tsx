import { Link } from 'react-router';
import { es } from '../../i18n/es.ts';
import { useMaybeAdminSession } from '../admin/useMaybeAdminSession.ts';

/**
 * T-E8-27, T-E7-119 (UC-03): a small bar over a product's page, shown only to an administrator signed in to the back
 * office, with the way to the product's form there. Visitors get nothing, not even its space.
 */
export function AdminBar({ productId }: { productId: string }) {
  const signedIn = useMaybeAdminSession();

  if (!signedIn) {
    return null;
  }
  return (
    <aside className="pdp-admin-bar" aria-label={es.product.adminBar}>
      <span>
        <strong>{es.product.adminBar}</strong> · {es.product.adminBarNote}
      </span>
      <Link to={`/admin/productos/${productId}`}>{es.product.adminEdit}</Link>
    </aside>
  );
}
