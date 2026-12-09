import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api/client.ts';
import { es } from '../../i18n/es.ts';
import { detailOrNoReviews, withHeader } from '../../test/catalogApi.ts';
import { renderRoute } from '../../test/renderRoute.tsx';
import { ProductShare, SHARE_NOTICE_MS } from './ProductShare.tsx';

const button = () => screen.getByRole('button', { name: es.product.share });

/** The browser's share sheet and clipboard, as each test needs them. */
function stubNavigator({ share, writeText }: { share?: (data: ShareData) => Promise<void>; writeText?: (text: string) => Promise<void> }) {
  Object.defineProperty(navigator, 'share', { configurable: true, value: share });
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: writeText === undefined ? undefined : { writeText } });
}

describe('share the product (UC-03, T-E7-94)', () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'share');
    Reflect.deleteProperty(navigator, 'clipboard');
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('given a phone with the share sheet, when "Compartir" is pressed, then the sheet opens with the product\'s name and address only', async () => {
    const share = vi.fn(() => Promise.resolve());
    const writeText = vi.fn(() => Promise.resolve());
    stubNavigator({ share, writeText });
    render(<ProductShare name="Pijama Luna" slug="luna" />);

    await userEvent.click(button());

    expect(share).toHaveBeenCalledWith({ title: 'Pijama Luna', url: `${window.location.origin}/producto/luna` });
    expect(writeText).not.toHaveBeenCalled();
    expect(screen.queryByText(es.product.shareCopied)).not.toBeInTheDocument();
  });

  it('given the sheet cancelled, when it closes, then nothing is said', async () => {
    stubNavigator({ share: () => Promise.reject(new DOMException('Cancelled', 'AbortError')) });
    render(<ProductShare name="Pijama Luna" slug="luna" />);

    await userEvent.click(button());

    expect(screen.queryByText(es.product.shareCopied)).not.toBeInTheDocument();
    expect(screen.queryByText(es.product.shareCopyFailed)).not.toBeInTheDocument();
  });

  it('given a computer without the sheet, when "Compartir" is pressed, then the address is copied and "Enlace copiado" shows for 3 seconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) });
    // After the setup, which puts its own clipboard on the navigator.
    const writeText = vi.fn(() => Promise.resolve());
    stubNavigator({ writeText });
    render(<ProductShare name="Pijama Luna" slug="luna" />);

    await user.click(button());

    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/producto/luna`);
    const note = await screen.findByText(es.product.shareCopied);
    expect(note).toHaveAttribute('aria-live', 'polite');
    act(() => {
      vi.advanceTimersByTime(SHARE_NOTICE_MS);
    });
    expect(screen.queryByText(es.product.shareCopied)).not.toBeInTheDocument();
  });

  it('given neither the sheet nor the clipboard, when "Compartir" is pressed, then it says to copy the address from the bar', async () => {
    stubNavigator({ writeText: () => Promise.reject(new Error('Denied')) });
    render(<ProductShare name="Pijama Luna" slug="luna" />);

    await userEvent.click(button());

    expect(await screen.findByText(es.product.shareCopyFailed)).toBeInTheDocument();
  });

  it('given a product page, when it shows, then "Compartir" is there', async () => {
    vi.spyOn(api, 'GET').mockImplementation(withHeader((path: string) => Promise.resolve(detailOrNoReviews(path))));

    renderRoute('/producto/luna');

    expect(await screen.findByRole('button', { name: es.product.share })).toBeInTheDocument();
  });
});
