import { SIGN_IN_PATH } from './AccountLink.tsx';

/** The query key of the sign-in page with the path to go back to once signed in (T-E7-10, UC-13). */
export const RETURN_KEY = 'volver';

/** The sign-in page that comes back to {@code path}, e.g. the checkout. */
export function signInBackTo(path: string): string {
  return `${SIGN_IN_PATH}?${new URLSearchParams({ [RETURN_KEY]: path }).toString()}`;
}

/**
 * Where to go once signed in: the path given, only when a browser would read it as one of this store, so the link
 * cannot send the customer to another site; "/" otherwise. "//host", "/\\host" and "/<tab>/host" are other sites to a
 * browser, so it is read as a browser reads it.
 */
export function returnPathOf(value: string | null): string {
  if (value?.startsWith('/') !== true) {
    return '/';
  }
  try {
    const url = new URL(value, window.location.origin);
    return url.origin === window.location.origin ? `${url.pathname}${url.search}${url.hash}` : '/';
  } catch {
    return '/';
  }
}
