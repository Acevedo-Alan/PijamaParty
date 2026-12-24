import { useEffect, useState } from 'react';
import { es } from '../../i18n/es.ts';
import { useIsPreview } from './previewMode.ts';
import { productPath } from './productTransition.ts';

/** How long "Enlace copiado" stays. */
export const SHARE_NOTICE_MS = 3000;

type Outcome = 'copied' | 'copyFailed' | null;

/**
 * UC-03 (T-E7-94): "Compartir" on the product page. Where the browser has the system's share sheet (phones), it opens
 * it with the product's name and address, whose link preview T-E6-23 draws; a cancelled sheet says nothing. Elsewhere
 * it copies the address and says so. Only the product goes in it, nothing about the visitor (R-05).
 */
export function ProductShare({ name, slug }: { name: string; slug: string }) {
  const [outcome, setOutcome] = useState<Outcome>(null);
  const preview = useIsPreview();

  useEffect(() => {
    if (outcome === null) {
      return;
    }
    const timer = setTimeout(() => {
      setOutcome(null);
    }, SHARE_NOTICE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [outcome]);

  async function share() {
    // A product still being edited may have no public page yet (UC-50).
    if (preview) {
      return;
    }
    const url = `${window.location.origin}${productPath(slug)}`;
    if (typeof navigator.share === 'function') {
      // A cancelled sheet rejects: nothing to say.
      await navigator.share({ title: name, url }).catch(() => undefined);
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setOutcome('copied');
    } catch {
      setOutcome('copyFailed');
    }
  }

  // T-E7-97: a round icon button beside the name; its answer floats below it, so nothing moves when it shows.
  return (
    <div className="pdp-share">
      <button
        type="button"
        className="pdp-share-button"
        aria-label={es.product.share}
        title={es.product.share}
        onClick={() => void share()}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
        </svg>
      </button>
      {/* A live region, not a second status: the page's status is the stock note. */}
      <p className="pdp-share-note" aria-live="polite">
        {outcome === 'copied' ? es.product.shareCopied : outcome === 'copyFailed' ? es.product.shareCopyFailed : null}
      </p>
    </div>
  );
}
