import { useLayoutEffect } from 'react';

/**
 * Gives the focus back to what had it when the component appeared, once it goes: a dialog that is taken out of the
 * page instead of closed leaves the focus nowhere. A layout effect, so it reads the focus before the dialog takes it.
 * It is given back once the dialog is out of the page: until then the rest is inert and the browser refuses it.
 */
export function useReturnFocus() {
  useLayoutEffect(() => {
    const opener = document.activeElement;
    return () => {
      queueMicrotask(() => {
        if (opener instanceof HTMLElement && opener.isConnected && document.activeElement === document.body) {
          opener.focus({ preventScroll: true });
        }
      });
    };
  }, []);
}
