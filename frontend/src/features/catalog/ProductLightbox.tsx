import { useId, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { PanelDialog } from '../../components/motion/PanelDialog.tsx';
import { es } from '../../i18n/es.ts';
import type { DetailImage } from './productDetailApi.ts';
import { useSwipe } from './useSwipe.ts';

interface ProductLightboxProps {
  open: boolean;
  images: readonly DetailImage[];
  /** The photo shown, shared with the gallery, so the main photo is this one when the view closes. */
  index: number;
  altFor: (index: number) => string;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}

/**
 * The enlarged view of the photos with their 1200 px files (E7): a modal dialog that slides up and closes with
 * Escape, a tap outside or its close button. Its content mounts again on every open, so the zoom starts reset.
 */
export function ProductLightbox({ open, onClose, ...stage }: ProductLightboxProps) {
  const titleId = useId();
  return (
    <PanelDialog open={open} from="bottom" className="product-lightbox" labelledBy={titleId} onDismiss={onClose}>
      <h2 id={titleId} className="visually-hidden">
        {es.product.enlarged}
      </h2>
      <button type="button" className="icon-btn product-lightbox-close" aria-label={es.product.closeEnlarged} onClick={onClose}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
      <LightboxStage {...stage} />
    </PanelDialog>
  );
}

/** Where the zoomed photo is anchored, in percent of its box. */
interface Zoom {
  x: number;
  y: number;
}

function pointIn(event: PointerEvent<HTMLElement> | MouseEvent<HTMLElement>): Zoom {
  const box = event.currentTarget.getBoundingClientRect();
  const clamp = (value: number) => Math.min(100, Math.max(0, value));
  return {
    x: clamp(((event.clientX - box.left) / box.width) * 100),
    y: clamp(((event.clientY - box.top) / box.height) * 100),
  };
}

/**
 * One photo fading into the next (E7 enlarged view): the one left stays below until the new one has faded in.
 * Pressing the photo zooms it to 2x around that point and the zoomed photo follows the pointer or finger.
 */
export function LightboxStage({
  images,
  index,
  altFor,
  onIndexChange,
  swipeable = true,
}: Omit<ProductLightboxProps, 'open' | 'onClose'> & {
  /** Off where a finger moves over a photo enlarged by pinching (the size tables): the arrows change it. */
  swipeable?: boolean;
}) {
  const [shown, setShown] = useState(index);
  const [leaving, setLeaving] = useState<number | null>(null);
  const [zoom, setZoom] = useState<Zoom | null>(null);
  // T-E7-122: the photo that did not load; retrying asks for it again.
  const [failed, setFailed] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const swipe = useSwipe(index, images.length, onIndexChange, swipeable && zoom === null);

  // A new photo: the one shown until now fades out under it and the zoom resets.
  if (shown !== index) {
    setLeaving(shown);
    setShown(index);
    setZoom(null);
  }

  const image = images[index];
  if (image === undefined) {
    return null;
  }
  const previous = leaving === null ? undefined : images[leaving];

  function go(next: number) {
    if (next >= 0 && next < images.length) {
      onIndexChange(next);
    }
  }

  function step(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      go(index + (event.key === 'ArrowRight' ? 1 : -1));
    }
  }

  const photoStyle = (
    zoom === null ? undefined : { transform: 'scale(2)', transformOrigin: `${String(zoom.x)}% ${String(zoom.y)}%` }
  ) satisfies CSSProperties | undefined;

  return (
    <div className="product-lightbox-body" onKeyDown={step}>
      {failed === image.largeSrc ? (
        <div className="product-lightbox-stage failed" role="alert">
          <p>{es.product.photoError}</p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setFailed(null);
              setAttempt(attempt + 1);
            }}
          >
            {es.product.retry}
          </button>
        </div>
      ) : (
      <div
        className={`product-lightbox-stage${zoom === null ? '' : ' zoomed'}`}
        {...swipe.handlers}
        onPointerMove={(event) => {
          if (zoom === null) {
            swipe.handlers.onPointerMove(event);
          } else {
            setZoom(pointIn(event));
          }
        }}
        onClick={(event) => {
          setZoom(zoom === null ? pointIn(event) : null);
        }}
      >
        {previous !== undefined && <img className="product-lightbox-leaving" src={previous.largeSrc} alt="" aria-hidden="true" />}
        <img
          key={`${image.largeSrc}#${String(attempt)}`}
          className="product-lightbox-photo"
          src={image.largeSrc}
          alt={altFor(index)}
          style={photoStyle}
          draggable={false}
          onAnimationEnd={() => {
            setLeaving(null);
          }}
          onError={() => {
            setFailed(image.largeSrc);
          }}
        />
      </div>
      )}
      <button
        type="button"
        className="icon-btn product-lightbox-zoom"
        aria-label={es.product.zoomPhoto}
        aria-pressed={zoom !== null}
        disabled={failed === image.largeSrc}
        onClick={() => {
          setZoom(zoom === null ? { x: 50, y: 50 } : null);
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="11" cy="11" r="6" />
          <path d="m20 20-4.3-4.3M11 8.5v5M8.5 11h5" />
        </svg>
      </button>
      {images.length > 1 && (
        <>
          <button
            type="button"
            className="icon-btn product-lightbox-nav prev"
            aria-label={es.product.previousPhoto}
            disabled={index === 0}
            onClick={() => {
              go(index - 1);
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m15 5-7 7 7 7" />
            </svg>
          </button>
          <button
            type="button"
            className="icon-btn product-lightbox-nav next"
            aria-label={es.product.nextPhoto}
            disabled={index === images.length - 1}
            onClick={() => {
              go(index + 1);
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m9 5 7 7-7 7" />
            </svg>
          </button>
          <p className="product-lightbox-count" aria-live="polite">
            {es.product.photoCount(index + 1, images.length)}
          </p>
        </>
      )}
    </div>
  );
}
