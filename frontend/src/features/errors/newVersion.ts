/**
 * T-E6-30: a tab left open during a deploy asks for page files the new build no longer has. Vite announces each file
 * of the app that fails to load, so the error page can tell it from an error of the page itself.
 */
const missingFiles = new WeakSet();

window.addEventListener('vite:preloadError', (event) => {
  missingFiles.add(event.payload);
});

export function isMissingFile(error: unknown): boolean {
  return error instanceof Error && missingFiles.has(error);
}

/** The buyer waits for this answer, so it is given up soon. */
const LIMIT_MS = 5_000;

/**
 * Whether the server has another build than the one this tab runs: its index.html no longer names the tab's scripts,
 * whose file names carry a hash. Without an answer (offline, maintenance) there is no new build to load. After a
 * reload the tab runs the server's build, so a page that keeps failing never reloads in a loop.
 */
export async function isNewVersionOut(): Promise<boolean> {
  const limit = new AbortController();
  const timer = setTimeout(() => {
    limit.abort();
  }, LIMIT_MS);
  try {
    const response = await fetch('/index.html', { cache: 'no-store', signal: limit.signal });
    if (!response.ok) {
      return false;
    }
    const html = await response.text();
    return [...document.querySelectorAll('script[type="module"][src^="/"]')].some(
      (script) => !html.includes(`"${script.getAttribute('src') ?? ''}"`),
    );
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
