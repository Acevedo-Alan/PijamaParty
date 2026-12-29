import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { es } from '../../i18n/es.ts';
import { BackToTop } from './BackToTop.tsx';

async function scrollTo(y: number) {
  vi.stubGlobal('scrollY', y);
  await act(async () => {
    window.dispatchEvent(new Event('scroll'));
    await new Promise((resolve) => requestAnimationFrame(resolve));
  });
}

describe('back to top (T-E7-159)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('given a listing scrolled past a screen and a half, when "Volver arriba" is pressed, then the page goes to its top and takes the focus', async () => {
    const toTop = vi.fn();
    vi.stubGlobal('scrollTo', toTop);
    render(<main><h1>Adultos</h1><BackToTop /></main>);
    const button = () => screen.queryByRole('button', { name: es.catalog.backToTop });
    expect(button()).not.toBeInTheDocument();

    await scrollTo(window.innerHeight);
    expect(button()).not.toBeInTheDocument();
    await scrollTo(window.innerHeight * 2);
    await userEvent.click(button() as HTMLElement);

    expect(toTop).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));
    expect(screen.getByRole('heading', { name: 'Adultos' })).toHaveFocus();
  });
});
