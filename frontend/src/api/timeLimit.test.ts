import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EARLY_LIMIT_MS } from '../earlyProduct.ts';
import { createQueryClient } from './queryClient.ts';
import { fetchWithin, fetchWithoutLimit, isTimeout, REQUEST_LIMIT_MS } from './timeLimit.ts';

const request = (signal?: AbortSignal) =>
  ({ signal: signal ?? new AbortController().signal }) as unknown as Request;

/** A server that never answers: only the signal ends the request. */
function hang() {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(
    (_, init) =>
      new Promise((_resolve, reject) => {
        const fail = () => {
          reject(init?.signal?.reason as Error);
        };
        if (init?.signal?.aborted === true) {
          fail();
        }
        init?.signal?.addEventListener('abort', fail);
      }),
  );
}

const outcomeOf = (response: Promise<Response>) => {
  const outcome = vi.fn();
  response.then(outcome, outcome);
  return outcome;
};

describe('time limit of the requests (RNF-21, T-E6-29)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('given a server that does not answer, when the limit passes, then the request fails as out of time', async () => {
    hang();
    const outcome = outcomeOf(fetchWithin(REQUEST_LIMIT_MS)(request()));

    await vi.advanceTimersByTimeAsync(REQUEST_LIMIT_MS - 1);
    expect(outcome).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);

    expect(outcome).toHaveBeenCalledOnce();
    expect(isTimeout(outcome.mock.calls[0]?.[0])).toBe(true);
  });

  it('given a request its page cancels, when it ends, then it is a cancellation and not a lack of time', async () => {
    hang();
    const page = new AbortController();
    const outcome = outcomeOf(fetchWithin(REQUEST_LIMIT_MS)(request(page.signal)));

    page.abort();
    await vi.advanceTimersByTimeAsync(0);

    expect(outcome).toHaveBeenCalledOnce();
    expect(isTimeout(outcome.mock.calls[0]?.[0])).toBe(false);
  });

  it('given a card charge, when it takes long, then its answer is still waited for', async () => {
    hang();
    const outcome = outcomeOf(fetchWithoutLimit(request()));

    await vi.advanceTimersByTimeAsync(120_000);

    expect(outcome).not.toHaveBeenCalled();
  });

  it('given a failed query, when it ran out of time, then it is not repeated on its own; another failure is, once', async () => {
    const asked = async (error: Error) => {
      const ask = vi.fn(() => Promise.reject(error));
      const client = createQueryClient();
      const done = client.query({
        queryKey: [error.name],
        queryFn: ask,
        ...client.getDefaultOptions().queries,
      });
      done.catch(() => undefined);
      await vi.advanceTimersByTimeAsync(10_000);
      return ask.mock.calls.length;
    };

    expect(await asked(new DOMException('No answer in time', 'TimeoutError'))).toBe(1);
    expect(await asked(new TypeError('Failed to fetch'))).toBe(2);
  });

  it('given the early product request, when compared, then it waits as long as the others', () => {
    expect(EARLY_LIMIT_MS).toBe(REQUEST_LIMIT_MS);
  });
});
