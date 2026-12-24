import { Link } from 'react-router';
import { Collapsible } from '../../components/Collapsible.tsx';
import { es } from '../../i18n/es.ts';
import { RETURNS_POLICY_PATH } from '../help/FaqLink.tsx';
import { isUnspecifiedMaterial } from './displayText.ts';
import type { ProductDetail } from './productDetailApi.ts';

/**
 * E7: the collapsed sections below the shipping cost: the composition, and exchanges and returns with the link to the
 * returns policy (T-E7-97). The size guide opens from the size label instead (T-E7-36).
 */
export function ProductSections({ product }: { product: ProductDetail }) {
  return (
    <div className="pdp-sections">
      <Collapsible title={es.product.composition} className="pdp-section">
        <dl className="pdp-facts">
          {product.material !== '' && !isUnspecifiedMaterial(product.material) && (
            <div>
              <dt>{es.product.material}</dt>
              <dd>{product.material}</dd>
            </div>
          )}
          <div>
            <dt>{es.product.season}</dt>
            <dd>{es.filters.seasons[product.season]}</dd>
          </div>
        </dl>
      </Collapsible>
      <Collapsible title={es.product.returns} className="pdp-section">
        <p>{es.product.returnsText}</p>
        {/* T-E7-97: the returns policy itself; the trust icons' link below keeps the FAQ. */}
        <Link to={RETURNS_POLICY_PATH}>{es.product.returnsLink}</Link>
      </Collapsible>
    </div>
  );
}
