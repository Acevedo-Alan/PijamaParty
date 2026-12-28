import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { isPurchasePath } from '../search/purchasePaths.ts';
import { returnPathOf } from './returnPath.ts';
import { isSigningOut, useSignOutFlow } from './signOutFlow.tsx';
import { firstName, useCustomer } from './useCustomer.ts';

/**
 * T-E7-72, T-E7-152: the welcome once the customer signs in, which SessionCard shows. A password sign-in greets at
 * once; a sign-in with Google or Facebook leaves the store, so "Continuar con …" marks the browser tab and the first
 * time the store knows the visitor again, it greets if signed in. It lives in memory, so it shows once per sign-in, and
 * never on the pages of the purchase, where it would be over what the customer came to do.
 */
interface Welcome {
  /** The first name to greet ("" without one) while the welcome shows; null otherwise. */
  name: string | null;
  /** Greets on the page the customer goes to. */
  greet: (name: string, path: string) => void;
  hide: () => void;
}

/** How long it stays unless it is closed. */
export const WELCOME_MS = 3500;

const WelcomeContext = createContext<Welcome | null>(null);

const PROVIDER_MARK = 'pijamaparty.welcome-after-provider';

/**
 * Called as the visitor leaves for a provider, with the page it should come back to (T-E7-151), as the provider always
 * returns to the home page; without storage (a private window) there is simply no welcome.
 */
export function markProviderSignIn(returnPath = '/'): void {
  try {
    sessionStorage.setItem(PROVIDER_MARK, returnPath);
  } catch {
    // No welcome then.
  }
}

/** Where a provider sign-in started in this tab goes back to, or null without one; the mark goes, so it greets once. */
function takeProviderMark(): string | null {
  try {
    const marked = sessionStorage.getItem(PROVIDER_MARK);
    sessionStorage.removeItem(PROVIDER_MARK);
    return marked;
  } catch {
    return null;
  }
}

export function WelcomeProvider({ children }: { children: ReactNode }) {
  const customer = useCustomer();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { step } = useSignOutFlow();
  // Each welcome is a new object, so a second sign-in in the same visit has its whole time.
  const [notice, setNotice] = useState<{ name: string } | null>(null);
  if (notice !== null && (isPurchasePath(pathname) || isSigningOut(step))) {
    setNotice(null);
  }

  const greet = useCallback((fullName: string, path: string) => {
    if (!isPurchasePath(path.split(/[?#]/, 1)[0] ?? path)) {
      setNotice({ name: firstName(fullName) });
    }
  }, []);

  // The return from a provider, once the store knows whether the visitor is signed in. The mark is read in the
  // timer, so an effect undone at once (React's strict mode) neither loses nor doubles the welcome.
  useEffect(() => {
    if (customer === undefined) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      const returnPath = takeProviderMark();
      if (returnPath !== null && customer !== null) {
        const path = returnPathOf(returnPath);
        if (window.location.pathname === '/' && path !== '/') {
          void navigate(path, { replace: true });
        }
        greet(customer.name, path);
      }
    }, 0);
    return () => {
      window.clearTimeout(timer);
    };
  }, [customer, greet, navigate]);

  useEffect(() => {
    if (notice === null) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setNotice(null);
    }, WELCOME_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [notice]);

  const hide = useCallback(() => {
    setNotice(null);
  }, []);

  const name = notice?.name ?? null;
  const welcome = useMemo(() => ({ name, greet, hide }), [name, greet, hide]);
  return <WelcomeContext value={welcome}>{children}</WelcomeContext>;
}

/** The welcome of the store layout; the sign-in page greets through it. */
export function useWelcome(): Welcome {
  const welcome = useContext(WelcomeContext);
  if (welcome === null) {
    throw new Error('useWelcome needs a WelcomeProvider (StoreLayout)');
  }
  return welcome;
}
