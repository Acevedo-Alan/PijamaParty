import { LazyChibi } from '../../components/chibi/LazyChibi.tsx';

/**
 * T-E8-40: the small cover of a product in the back office's lists, or the chibi while it has no photo. The product's
 * name is always beside it, so it says nothing to screen readers. The size is fixed, so nothing moves when it arrives.
 */
export function ProductThumb({ coverUrl }: { coverUrl: string | null }) {
  return (
    <span className="product-thumb" aria-hidden="true">
      {coverUrl === null ? (
        <LazyChibi mood="puzzled" pose="search" className="product-thumb-chibi" />
      ) : (
        <img src={coverUrl} alt="" width={56} height={56} loading="lazy" decoding="async" />
      )}
    </span>
  );
}
