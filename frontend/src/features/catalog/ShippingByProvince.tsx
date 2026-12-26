import { useId, useState } from 'react';
import { es } from '../../i18n/es.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import type { Province } from '../help/shippingRatesApi.ts';
import { whatsAppUrl } from '../help/storeContact.ts';
import { useShippingRates } from '../help/useShippingRates.ts';
import { useStoreContact } from '../help/useStoreContact.ts';

const PROVINCES = Object.keys(es.provinces) as Province[];

/**
 * D-07: the shipping cost of the province the visitor picks, the same the checkout charges (UC-12). Shipping is
 * priced per province, so there is no postal code to type. A province without a cost, or costs that could not be read,
 * send the visitor to the store's WhatsApp (T-E7-135).
 */
export function ShippingByProvince() {
  const rates = useShippingRates();
  const [province, setProvince] = useState<Province | ''>('');
  const selectId = useId();

  const zone = rates.data?.zones.find((rate) => rate.province === province);

  return (
    <div className="shipping-estimator">
      <label htmlFor={selectId}>{es.product.shipping}</label>
      <select
        id={selectId}
        name="province"
        autoComplete="off"
        value={province}
        onChange={(event) => {
          setProvince(event.target.value as Province | '');
        }}
      >
        <option value="">{es.product.chooseProvince}</option>
        {PROVINCES.map((code) => (
          <option key={code} value={code}>
            {es.provinces[code]}
          </option>
        ))}
      </select>
      <p className="shipping-result" aria-live="polite">
        {province !== '' &&
          (rates.isPending ? (
            es.product.shippingLoading
          ) : zone === undefined ? (
            <NoCost />
          ) : zone.costCents === 0 ? (
            es.product.freeShippingTo(es.provinces[province])
          ) : (
            es.product.shippingTo(es.provinces[province], formatMoney(zone.costCents))
          ))}
      </p>
    </div>
  );
}

/** Where to ask for a cost the store has not loaded: its WhatsApp, or just the words without a number (UC-36). */
function NoCost() {
  const number = useStoreContact().whatsAppNumber;
  if (number === undefined) {
    return <>{es.product.noShippingCost}.</>;
  }
  return (
    <>
      {es.product.noShippingCost},{' '}
      <a href={whatsAppUrl(number)} target="_blank" rel="noopener noreferrer">
        {es.product.askShippingCost}
      </a>
      .
    </>
  );
}
