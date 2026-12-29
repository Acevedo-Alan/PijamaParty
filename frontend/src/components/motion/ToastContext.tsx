import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

/** What a notice is about: it decides its drawing and how long it stays. */
export type ToastKind = 'removed' | 'added' | 'error' | 'info';

export interface ToastContent {
  kind: ToastKind;
  text: string;
  /** The product's photo, for an added one. */
  image?: { src: string; srcSet: string };
  /** The notice's only button; pressing it also closes the notice. */
  action?: { label: string; accessibleName?: string; onPress: () => void };
}

export interface ShownToast extends ToastContent {
  id: number;
}

interface Toasts {
  toasts: readonly ShownToast[];
  /** Shows a notice; the oldest one leaves when there are more than two, and the same notice is not repeated. */
  show: (toast: ToastContent) => void;
  dismiss: (id: number) => void;
  clear: () => void;
}

const MAX_TOASTS = 2;

const ToastContext = createContext<Toasts | null>(null);

/** The store's notices (T-E7-157): kept here, drawn by the ToastStack of the open panel or of the page. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [{ toasts }, setState] = useState<{ next: number; toasts: readonly ShownToast[] }>({ next: 1, toasts: [] });
  const actions = useMemo(
    () => ({
      show(toast: ToastContent) {
        setState(({ next, toasts: current }) => ({
          next: next + 1,
          toasts: [...current.filter(({ kind, text }) => kind !== toast.kind || text !== toast.text), { ...toast, id: next }].slice(
            -MAX_TOASTS,
          ),
        }));
      },
      dismiss(id: number) {
        setState((state) => ({ ...state, toasts: state.toasts.filter((toast) => toast.id !== id) }));
      },
      clear() {
        setState((state) => (state.toasts.length === 0 ? state : { ...state, toasts: [] }));
      },
    }),
    [],
  );
  const value = useMemo(() => ({ toasts, ...actions }), [toasts, actions]);
  return <ToastContext value={value}>{children}</ToastContext>;
}

export function useToasts(): Toasts {
  const state = useContext(ToastContext);
  if (state === null) {
    throw new Error('useToasts needs a ToastProvider');
  }
  return state;
}
