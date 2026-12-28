import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { flushSync } from 'react-dom';
import { useLocation, useNavigate } from 'react-router';
import { preloadChibi } from '../../components/chibi/LazyChibi.tsx';
import { focusPage } from '../../components/focusPage.ts';
import { es } from '../../i18n/es.ts';
import { keptCheckoutDraft } from '../checkout/checkoutDraftStore.ts';
import { signOut } from './accountApi.ts';
import { AccountSheet } from './AccountSheet.tsx';
import { forgetAccount } from './forgetAccount.ts';
import { isAccountAreaPath } from './paths.ts';

/**
 * T-E7-152, the steps of "Salir" (UC-19), which SessionCard shows:
 * - `pending`: the request is on its way.
 * - `ended`: the server ended the session. The account is forgotten at once, whatever the card does: an account page
 *   shows nothing from here on (AccountArea). `refused`: it did not, and the customer stays in.
 *   Both wait until the card has been on screen for LEAVING_MIN_MS, so it does not flicker.
 * - `goodbye`: for about a second; then the store goes home from an account page, and stays anywhere else.
 * - `failed`: until it is tried again or closed.
 *
 * T-E7-148: with a purchase halfway it asks first. A goodbye without the server's answer would leave the session open
 * on a shared device.
 */
export type SignOutStep = 'idle' | 'pending' | 'ended' | 'refused' | 'goodbye' | 'failed';

interface SignOutFlow {
  step: SignOutStep;
  start: () => void;
  /** Tries again after a failure, with nothing more to ask. */
  retry: () => void;
  /** Closes the failure. */
  dismiss: () => void;
}

const SignOutContext = createContext<SignOutFlow | null>(null);

export const LEAVING_MIN_MS = 700;
/** The goodbye's second gives way when the server took long, so all of it lasts about 1.8 s when it can. */
export const GOODBYE_MS = 1000;
const GOODBYE_MIN_MS = 600;
const TOTAL_MS = 1800;

export function SignOutProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [step, setStep] = useState<SignOutStep>('idle');
  const [asking, setAsking] = useState(false);
  const startedAt = useRef(0);

  const { mutate } = useMutation({
    mutationFn: signOut,
    // Without a connection it fails at once instead of waiting for one.
    networkMode: 'always',
    onSuccess: () => {
      // Committed first, so no account page is on screen when the account is forgotten: it would go to sign in.
      flushSync(() => {
        setStep('ended');
      });
      forgetAccount(queryClient);
    },
    onError: () => {
      setStep('refused');
    },
  });

  const leave = useCallback(() => {
    startedAt.current = performance.now();
    setAsking(false);
    setStep('pending');
    mutate();
  }, [mutate]);

  const start = useCallback(() => {
    if (isSigningOut(step)) {
      return;
    }
    if (keptCheckoutDraft() === null) {
      leave();
    } else {
      setAsking(true);
    }
  }, [step, leave]);

  const stay = useCallback(() => {
    setAsking(false);
  }, []);

  const dismiss = useCallback(() => {
    setStep('idle');
  }, []);

  const next = useEffectEvent(async () => {
    if (step === 'ended') {
      setStep('goodbye');
    } else if (step === 'refused') {
      setStep('failed');
    } else {
      if (isAccountAreaPath(pathname)) {
        // Committed at once, not as a transition, so the empty account page is never seen without the card.
        await navigate('/', { flushSync: true });
      } else if (document.activeElement === null || document.activeElement === document.body) {
        // "Salir" went away with the account, and the focus with it (WCAG 2.4.3).
        focusPage();
      }
      setStep('idle');
    }
  });

  useEffect(() => {
    if (step !== 'ended' && step !== 'refused' && step !== 'goodbye') {
      return undefined;
    }
    const elapsed = performance.now() - startedAt.current;
    const wait =
      step === 'goodbye'
        ? Math.min(GOODBYE_MS, Math.max(GOODBYE_MIN_MS, TOTAL_MS - elapsed))
        : Math.max(0, LEAVING_MIN_MS - elapsed);
    const timer = window.setTimeout(() => {
      void next();
    }, wait);
    return () => {
      window.clearTimeout(timer);
    };
  }, [step]);

  const flow = useMemo(() => ({ step, start, retry: leave, dismiss }), [step, start, leave, dismiss]);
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

/** What a "Salir" needs; the card's chibi is fetched as soon as one is on screen, so the card opens with it. */
export function useSignOutButton() {
  const { step, start } = useSignOutFlow();
  useEffect(preloadChibi, []);
  return { busy: isSigningOut(step), start };
}

/** True from the moment "Salir" is pressed until the goodbye goes, or the server refuses. */
export function isSigningOut(step: SignOutStep): boolean {
  return step !== 'idle' && step !== 'failed';
}

/** True once the account is forgotten, until the store has left its pages. */
export function isLeaving(step: SignOutStep): boolean {
  return step === 'ended' || step === 'goodbye';
}
