import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { es } from '../../i18n/es.ts';
import { withRoot } from '../../routes.tsx';

/** The routes under a query cache, as main.tsx renders them: the error page asks for the store's contact. */
function renderRouter(router: ReturnType<typeof createMemoryRouter>) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

describe('route states (T-E8-21)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('given a lazy page whose chunk fails, when it is opened, then the Spanish error page offers to reload', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const reload = vi.fn();
    vi.stubGlobal('location', { reload });
    const failing = withRoot([
      { path: '/roto', lazy: () => Promise.reject(new Error('Failed to fetch dynamically imported module')) },
    ]);
    renderRouter(createMemoryRouter(failing, { initialEntries: ['/roto'] }));

    expect(await screen.findByRole('heading', { level: 1, name: es.routeError.title })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: es.routeError.reload }));
    expect(reload).toHaveBeenCalledOnce();
    expect(screen.getByRole('link', { name: es.notFound.backToStore })).toHaveAttribute('href', '/');
  });

  it('given a slow lazy page, when navigating to it, then a status says it is loading until it arrives', async () => {
    type Page = { Component: () => ReactElement };
    let release: (page: Page) => void = () => undefined;
    const slow = withRoot([
      { path: '/', element: <p>inicio</p> },
      {
        path: '/lenta',
        lazy: () =>
          new Promise<Page>((resolve) => {
            release = resolve;
          }),
      },
    ]);
    const router = createMemoryRouter(slow, { initialEntries: ['/'] });
    renderRouter(router);

    void router.navigate('/lenta');
    expect(await screen.findByText(es.routeError.loading)).toBeInTheDocument();

    release({ Component: () => <h1>lista</h1> });
    expect(await screen.findByRole('heading', { name: 'lista' })).toBeInTheDocument();
    expect(screen.queryByText(es.routeError.loading)).not.toBeInTheDocument();
  });
});

describe('a tab left open during a deploy (T-E6-30)', () => {
  const reload = vi.fn();
  let script: HTMLScriptElement;

  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.stubGlobal('location', { reload });
    script = document.createElement('script');
    script.type = 'module';
    script.setAttribute('src', '/assets/index-old.js');
    document.head.append(script);
  });

  afterEach(() => {
    script.remove();
    reload.mockClear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  /** Opens a page whose file fails to load, as Vite reports it, or that fails on its own. */
  function openFailing({ missingFile }: { missingFile: boolean }) {
    const failing = withRoot([
      {
        path: '/roto',
        lazy: () => {
          const error = new TypeError('Failed to fetch dynamically imported module');
          if (missingFile) {
            window.dispatchEvent(Object.assign(new Event('vite:preloadError'), { payload: error }));
          }
          return Promise.reject(error);
        },
      },
    ]);
    renderRouter(createMemoryRouter(failing, { initialEntries: ['/roto'] }));
  }

  const serverHas = (name: string, status = 200) =>
    vi.spyOn(globalThis, 'fetch').mockImplementation(() =>
      Promise.resolve(new Response(`<script type="module" src="/assets/${name}"></script>`, { status })),
    );
  const errorPage = () => screen.findByRole('heading', { level: 1, name: es.routeError.title });

  it('given a missing file and a new build, when the page fails, then it reloads once and shows no error', async () => {
    serverHas('index-new.js');
    openFailing({ missingFile: true });

    await waitFor(() => {
      expect(reload).toHaveBeenCalledOnce();
    });
    expect(screen.queryByRole('heading', { name: es.routeError.title })).not.toBeInTheDocument();
  });

  it('given a missing file and the same build, when the page fails, then the error page shows and nothing reloads', async () => {
    serverHas('index-old.js');
    openFailing({ missingFile: true });

    expect(await errorPage()).toBeInTheDocument();
    expect(reload).not.toHaveBeenCalled();
  });

  it('given the maintenance page or no connection, when the page fails, then nothing reloads', async () => {
    const answer = serverHas('other.js', 503);
    openFailing({ missingFile: true });
    expect(await errorPage()).toBeInTheDocument();
    cleanup();

    answer.mockRejectedValue(new TypeError('Failed to fetch'));
    openFailing({ missingFile: true });
    expect(await errorPage()).toBeInTheDocument();
    expect(reload).not.toHaveBeenCalled();
  });

  it('given an error of the page itself, when it shows, then the build is not even asked for', async () => {
    const answer = serverHas('index-new.js');
    openFailing({ missingFile: false });

    expect(await errorPage()).toBeInTheDocument();
    expect(answer.mock.calls.filter(([url]) => url === '/index.html')).toHaveLength(0);
    expect(reload).not.toHaveBeenCalled();
  });
});
