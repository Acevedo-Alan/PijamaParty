import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { ToastStack } from '../../components/motion/Toast.tsx';
import { useToasts } from '../../components/motion/ToastContext.tsx';
import { useCartPanel } from './CartPanelContext.tsx';

/** The page's notices (T-E7-157) while the cart panel, which shows its own, is closed. They do not follow to another page. */
export function StoreToasts() {
  const { isOpen } = useCartPanel();
  const { clear } = useToasts();
  const { pathname } = useLocation();
  useEffect(() => clear, [pathname, clear]);
  return isOpen ? null : <ToastStack className="on-page" />;
}
