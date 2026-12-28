import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Toast } from '../../components/motion/Toast.tsx';
import { usePrefersReducedMotion } from '../../components/motion/usePrefersReducedMotion.ts';
import { es } from '../../i18n/es.ts';
import { duration } from '../../styles/motion.ts';
import { keptCheckoutDraft } from '../checkout/checkoutDraftStore.ts';
import { signOut } from './accountApi.ts';
import { AccountSheet } from './AccountSheet.tsx';
import { forgetAccount } from './forgetAccount.ts';
import { isAccountAreaPath } from './paths.ts';

/**
 * T-E7-66, the steps of "Salir" (UC-19):
 * - `pending`: the sign-out request is on its way; "Salir" says "Saliendo…" and the other links fade.
 * - `leaving`: the request answered; for --dur-panel the header's list closes upwards, the account icon loses its dot
 *   and an account page fades out. Then, from an account page, the store goes home, and only once home shows is the
 *   account forgotten (before, the account page would send the visitor to sign in); the goodbye drops in under the
 *   header and the flow is `idle` again.
 *
 * T-E7-148: with a purchase halfway it asks first, and when the server does not end the session the customer stays in
 * and is told so: a goodbye would leave the session open on a shared device.
 */
export type SignOutPhase = 'idle' | 'pending' | 'leaving';

interface SignOutFlow {
  phase: SignOutPhase;
  start: () => void;
  notice: Notice | null;
  hideNotice: () => void;
}

type Notice = 'goodbye' | 'failed';

const SignOutContext = createContext<SignOutFlow | null>(null);

const LEAVE_MS = duration.panel * 1000;
/** How long the goodbye and the welcome stay, as the progress bar under them shows. */
export const NOTICE_MS = 4500;

export function SignOutProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const reduced = usePrefersReducedMotion();
  const [phase, setPhase] = useState<SignOutPhase>('idle');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [asking, setAsking] = useState(false);

  const { mutate } = useMutation({
    mutationFn: signOut,
    // Without a connection it fails at once instead of waiting for one.
    networkMode: 'always',
    onSuccess: () => {
      setPhase('leaving');
    },
    onError: () => {
      setPhase('idle');
      setNotice('failed');
    },
  });

  const leave = useCallback(() => {
    setAsking(false);
    setNotice(null);
    setPhase('pending');
    mutate();
  }, [mutate]);

  const start = useCallback(() => {
    if (phase !== 'idle') {
      return;
    }
    if (keptCheckoutDraft() === null) {
      leave();
    } else {
      setAsking(true);
    }
  }, [phase, leave]);

  const stay = useCallback(() => {
    setAsking(false);
  }, []);

  const goAway = useEffectEvent(async () => {
    if (isAccountAreaPath(pathname)) {
      // Committed at once, not as a transition, so no account page is on screen when the account is forgotten.
      await navigate('/', { flushSync: true });
    }
    forgetAccount(queryClient);
    setPhase('idle');
    setNotice('goodbye');
  });

  useEffect(() => {
    if (phase !== 'leaving') {
      return undefined;
    }
    // Under reduced motion nothing moves, so nothing is waited for.
    const timer = window.setTimeout(
      () => {
        void goAway();
      },
      reduced ? 0 : LEAVE_MS,
    );
    return () => {
      window.clearTimeout(timer);
    };
  }, [phase, reduced]);

  useEffect(() => {
    if (notice === null) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setNotice(null);
    }, NOTICE_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [notice]);

  const hideNotice = useCallback(() => {
    setNotice(null);
  }, []);

  const flow = useMemo(() => ({ phase, start, notice, hideNotice }), [phase, start, notice, hideNotice]);
  return (
    <SignOutContext value={flow}>
      {children}
      <SignOutQuestion open={asking} onLeave={leave} onStay={stay} />
    </SignOutContext>
  );
}

const question = es.account.signOutQuestion;

/** Before leaving a purchase halfway (T-E7-148); anything but "Salir igual" stays. */
function SignOutQuestion({ open, onLeave, onStay }: { open: boolean; onLeave: () => void; onStay: () => void }) {
  const titleId = useId();
  return (
    <AccountSheet open={open} labelledBy={titleId} onDismiss={onStay} onClosed={() => undefined}>
      <h2 id={titleId}>{question.title}</h2>
      <p>{question.text}</p>
      <div className="sign-out-question">
        <button type="button" className="btn" onClick={onStay}>
          {question.stay}
        </button>
        <button type="button" className="btn btn-secondary" onClick={onLeave}>
          {question.leave}
        </button>
      </div>
    </AccountSheet>
  );
}

/** The sign-out flow of the store layout; every "Salir" of the header, the phone menu and the account area uses it. */
export function useSignOutFlow(): SignOutFlow {
  const flow = useContext(SignOutContext);
  if (flow === null) {
    throw new Error('useSignOutFlow needs a SignOutProvider (StoreLayout)');
  }
  return flow;
}

/** True from the moment "Salir" is pressed until the account is forgotten. */
export function isSigningOut(phase: SignOutPhase): boolean {
  return phase !== 'idle';
}

/** True while the account's things leave the screen (the header's list, its icon's dot, an account page). */
export function isLeaving(phase: SignOutPhase): boolean {
  return phase === 'leaving';
}

/** The goodbye under the header (T-E7-66): a pill that drops in and goes after NOTICE_MS, with a thin bar that runs out. */
export function SignOutNotice() {
  const { phase, notice, hideNotice } = useSignOutFlow();
  // The status region joins the page when "Salir" is pressed, before the goodbye enters it, so screen readers announce
  // it; until then the page keeps a single status region of its own.
  const [needed, setNeeded] = useState(false);
  if (isSigningOut(phase) && !needed) {
    setNeeded(true);
  }
  if (!needed) {
    return null;
  }
  return (
    <div className="session-notice">
      <Toast open={notice !== null} close={{ label: es.account.closeNotice, onClose: hideNotice }}>
        {notice === 'failed' ? (
          es.account.signOutFailed
        ) : (
          <span data-kaomoji={es.kaomoji.bye}>{es.account.signedOutNotice}</span>
        )}
      </Toast>
    </div>
  );
}
