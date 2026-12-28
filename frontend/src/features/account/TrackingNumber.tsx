import { es } from '../../i18n/es.ts';
import { CopyValue } from './CopyValue.tsx';

/** The parcel's number with "Copiar seguimiento": Correo Argentino's page does not take it in its address (T-E4-07). */
export function TrackingNumber({ number }: { number: string }) {
  return <CopyValue value={number} action={es.account.orders.copy} />;
}
