import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { clearAdmin, maybeAdmin } from './adminHint.ts';
import { sessionQuery } from './useSession.ts';

/**
 * Whether an administrator is signed in to the back office, for the store's pages (T-E8-27, T-E1-25). The session is
 * asked only when this browser holds the hint of an earlier back-office session; anyone else makes no request. A
 * refused check removes the hint. With `fresh`, the page asks again even if the app already knew the answer.
 */
export function useMaybeAdminSession({ fresh = false }: { fresh?: boolean } = {}): boolean {
  const session = useQuery({ ...sessionQuery, enabled: maybeAdmin(), ...(fresh ? { staleTime: 0 } : {}) });
  const status = session.data?.status;

  useEffect(() => {
    if (status !== undefined && status !== 'signedIn') {
      clearAdmin();
    }
  }, [status]);

  return status === 'signedIn';
}
