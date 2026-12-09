import { AnimatePresence, m } from 'motion/react';
import type { ReactNode } from 'react';
import { duration, ease } from '../../styles/motion.ts';
import { useActionMotion } from './useActionMotion.ts';
import './Toast.css';

/** The notice's own "×": a notice placed beside another close button goes without it (T-E7-87). */
interface ToastClose {
  label: string;
  onClose: () => void;
}

interface ToastProps {
  open: boolean;
  close?: ToastClose | undefined;
  children: ReactNode;
}

/**
 * A short notice where it is placed, across its container (E7 motion): it drops in in answer to an action and rises
 * away on close. The status region stays on the page, so screen readers announce what enters it.
 */
export function Toast({ open, close, children }: ToastProps) {
  const motion = useActionMotion({
    hidden: { y: -12, opacity: 0 },
    shown: { y: 0, opacity: 1 },
    transition: { duration: duration.base, ease: ease.pop },
  });
  return (
    <div className="toast-region" role="status">
      <AnimatePresence>
        {open && (
          <m.div key="toast" className={close === undefined ? 'toast toast-bare' : 'toast'} {...motion}>
            <p>{children}</p>
            {close !== undefined && (
              <button type="button" className="icon-btn" aria-label={close.label} onClick={close.onClose}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            )}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
