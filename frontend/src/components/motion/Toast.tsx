import { AnimatePresence, m } from 'motion/react';
import type { ReactNode } from 'react';
import { duration, ease } from '../../styles/motion.ts';
import { useActionMotion } from './useActionMotion.ts';
import './Toast.css';

interface ToastProps {
  open: boolean;
  children: ReactNode;
}

/**
 * A short notice where it is placed, across its container (E7 motion): it drops in in answer to an action and rises
 * away on close. It has no button of its own, as it sits beside one that closes (T-E7-87). The status region stays on the page, so screen readers announce what enters it.
 */
export function Toast({ open, children }: ToastProps) {
  const motion = useActionMotion({
    hidden: { y: -12, opacity: 0 },
    shown: { y: 0, opacity: 1 },
    transition: { duration: duration.base, ease: ease.pop },
  });
  return (
    <div className="toast-region" role="status">
      <AnimatePresence>
        {open && (
          <m.div key="toast" className="toast" {...motion}>
            <p>{children}</p>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
