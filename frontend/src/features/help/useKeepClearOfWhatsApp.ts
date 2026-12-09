import { useEffect } from 'react';

/** Set on `<html>` while something the floating button must not cover sits under it; whatsAppButton.css reads it. */
export const WHATSAPP_CLEAR = 'data-whatsapp-clear';

/**
 * The band at the bottom of the screen where the floating button sits (56 px, 16 px from the edge): the bottom 15 %
 * of the viewport, as an observer's root margin, so it covers the button on any phone (127 px on an 844 px screen).
 */
const BUTTON_BAND = '-85% 0px 0px 0px';

/** The phone layout, where a photo spans the whole width and so runs under the button (the prototype's 860 px). */
const PHONE = '(max-width: 859px)';

const covering = new Set<Element>();

function sync() {
  if (covering.size > 0) {
    document.documentElement.setAttribute(WHATSAPP_CLEAR, '');
  } else {
    document.documentElement.removeAttribute(WHATSAPP_CLEAR);
  }
}

/**
 * T-E7-88: while this element runs under the floating WhatsApp button, the button steps aside, so it never covers the
 * carousel's slide picker or the corner of a product's photo. `phonesOnly`: only where the element spans the width
 * (the product gallery sits in the left column on a computer, away from the button). The element comes from a
 * callback ref kept in state, so a swapped element is observed in its turn.
 */
export function useKeepClearOfWhatsApp(target: Element | null, { phonesOnly = false } = {}) {
  useEffect(() => {
    if (target === null || typeof IntersectionObserver === 'undefined') {
      return;
    }
    // Without matchMedia (an old browser, or jsdom) every width counts as a phone's.
    const phone = phonesOnly && typeof window.matchMedia === 'function' ? window.matchMedia(PHONE) : null;
    let under = false;
    const update = () => {
      if (under && (phone === null || phone.matches)) {
        covering.add(target);
      } else {
        covering.delete(target);
      }
      sync();
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        under = entry?.isIntersecting === true;
        update();
      },
      { rootMargin: BUTTON_BAND },
    );
    observer.observe(target);
    phone?.addEventListener('change', update);
    return () => {
      observer.disconnect();
      phone?.removeEventListener('change', update);
      covering.delete(target);
      sync();
    };
  }, [target, phonesOnly]);
}
