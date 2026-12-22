import { QueryClient } from '@tanstack/react-query';
import { isTimeout } from './timeLimit.ts';

/**
 * Server state (ARCHITECTURE.md section 11). Expected business answers such as an unknown category come back as
 * data, so a retry only follows an unexpected failure. A request that ran out of time is not repeated on its own: the
 * visitor already waited, and the page offers "Reintentar" (T-E6-29).
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: 60_000, retry: (failures, error) => failures < 1 && !isTimeout(error), refetchOnWindowFocus: false },
    },
  });
}
