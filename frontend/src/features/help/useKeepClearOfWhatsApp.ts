import { useEffect } from 'react';

/** Set on `<html>` while something the floating button must not cover sits under it; whatsAppButton.css reads it. */
export const WHATSAPP_CLEAR = 'data-whatsapp-clear';

/**
 * The band at the bottom of the screen where the floating button sits (56 px, 16 px from the edge): the bottom 15 %
 * of the viewport, as an observer's root margin, so it covers the button on any phone (127 px on an 844 px screen).
 */
const BUTTON_BAND = '-85% 0px 0px 0px';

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
 * home carousel's slide picker. The element comes from a callback ref kept in state, so a swapped element is observed
 * in its turn.
 */
export function useKeepClearOfWhatsApp(target: Element | null) {
  useEffect(() => {
    if (target === null || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting === true) {
          covering.add(target);
        } else {
          covering.delete(target);
        }
        sync();
      },
      { rootMargin: BUTTON_BAND },
    );
    observer.observe(target);
    return () => {
      observer.disconnect();
      covering.delete(target);
      sync();
    };
  }, [target]);
}
