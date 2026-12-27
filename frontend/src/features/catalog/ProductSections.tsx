import { useId, useState } from 'react';
import { Link } from 'react-router';
import { Foldout } from '../../components/Foldout.tsx';
import { es } from '../../i18n/es.ts';
import { RETURNS_POLICY_PATH } from '../help/FaqLink.tsx';
import { isUnspecifiedMaterial } from './displayText.ts';
import type { ProductDetail } from './productDetailApi.ts';
import { useOpenOnComputer } from './useOpenOnComputer.ts';

/**
 * What a long description is: past these characters or lines its section starts closed on a computer too (T-E7-137) and,
 * once open, it is cut to its first lines (productDetail.css), with "Ver más". Change them here.
 */
const LONG_TEXT = 400;
const MANY_LINES = 9;

function isLong(text: string): boolean {
  return text.length > LONG_TEXT || text.split('\n').length > MANY_LINES;
}

/** The product's own text, as it was written. Cut only for the eyes: a screen reader always reads it whole. */
function Description({ text }: { text: string }) {
  const [whole, setWhole] = useState(false);
  const textId = useId();
  if (!isLong(text)) {
    return <p className="pdp-desc">{text}</p>;
  }
  return (
    <>
      <p id={textId} className={whole ? 'pdp-desc' : 'pdp-desc cut'}>
        {text}
      </p>
      <button
        type="button"
        className="link-btn pdp-desc-more"
        aria-expanded={whole}
        aria-controls={textId}
        onClick={() => {
          setWhole(!whole);
        }}
      >
        {whole ? es.product.seeLess : es.product.seeMore}
      </button>
    </>
  );
}

/**
 * T-E7-121: the folding sections at the end of the purchase card, as the questions of the FAQ: the description with the
 * material and the season, the deliveries (the FAQ's own answer) and the returns with the link to their policy
 * (T-E7-97). The size guide opens from the size label instead (T-E7-36).
 */
export function ProductSections({ product }: { product: ProductDetail }) {
  const description = useOpenOnComputer(!isLong(product.description));
  return (
    <div className="pdp-sections">
      <Foldout title={es.product.description} ref={description}>
        {product.description !== '' && <Description text={product.description} />}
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
      </Foldout>
      <Foldout title={es.product.deliveries}>
        <p>{es.faq.delivery.answer}</p>
        <p>{es.faq.delivery.tracking}</p>
      </Foldout>
      <Foldout title={es.product.returns}>
        <p>{es.product.returnsText}</p>
        {/* T-E7-97: the returns policy itself; the trust icons' link below keeps the FAQ. */}
        <Link to={RETURNS_POLICY_PATH}>{es.product.returnsLink}</Link>
      </Foldout>
    </div>
  );
}
