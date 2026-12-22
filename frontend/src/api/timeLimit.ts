/** RNF-21 (T-E6-29): how long the store waits for the API before saying it did not answer. */
export const REQUEST_LIMIT_MS = 15_000;

/** Confirming the order and paying it again wait for the payment provider, which has its own limits on the server. */
export const PAYMENT_LIMIT_MS = 30_000;

/** Whether a request failed because it ran out of time. */
export function isTimeout(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'TimeoutError';
}

/**
 * A `fetch` that gives up after {@code limitMs}, reading the body included, so the timer goes on once the headers
 * arrive: aborting a request that already ended does nothing. A request cancelled by its caller stays cancelled.
 */
export function fetchWithin(limitMs: number): (request: Request) => Promise<Response> {
  return (request) => {
    const limit = new AbortController();
    const timer = setTimeout(() => {
      limit.abort(new DOMException('No answer in time', 'TimeoutError'));
    }, limitMs);
    const cancel = () => {
      clearTimeout(timer);
      limit.abort(request.signal.reason);
    };
    if (request.signal.aborted) {
      cancel();
    } else {
      request.signal.addEventListener('abort', cancel, { once: true });
    }
    return fetch(request, { signal: limit.signal });
  };
}

/** For the card charge, whose answer is always waited for. */
export const fetchWithoutLimit = (request: Request): Promise<Response> => fetch(request);
