import { useEffect, useState } from 'react';
import { focusPage } from '../../components/focusPage.ts';
import { usePrefersReducedMotion } from '../../components/motion/usePrefersReducedMotion.ts';
import { es } from '../../i18n/es.ts';

/** It shows once the page has scrolled this many screens. */
const SCREENS = 1.5;

/** "Volver arriba" (T-E7-159): over the WhatsApp button once a listing has scrolled well past its start. */
export function BackToTop() {
  const reduced = usePrefersReducedMotion();
  const [shown, setShown] = useState(false);
  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      setShown(window.scrollY > window.innerHeight * SCREENS);
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(read);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);
  return (
    <button
      type="button"
      className="back-to-top"
      aria-label={es.catalog.backToTop}
      hidden={!shown}
      onClick={() => {
        // The button leaves with the scroll: the focus goes to the page's start with it.
        focusPage();
        window.scrollTo({ top: 0, left: 0, behavior: reduced ? 'instant' : 'smooth' });
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 14.5l6-6 6 6" />
      </svg>
    </button>
  );
}
