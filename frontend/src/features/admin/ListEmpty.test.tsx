import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { ListEmpty } from './ListEmpty.tsx';

describe('empty lists of the back office (T-E7-158)', () => {
  it('given nothing to list, when shown, then the chibi sleeps over the words', async () => {
    const { container } = render(<ListEmpty>Todavía no hay pedidos.</ListEmpty>);

    expect(screen.getByText('Todavía no hay pedidos.')).toBeInTheDocument();
    expect(screen.queryByText(esAdmin.listEmpty.filteredHint)).not.toBeInTheDocument();
    await expect.poll(() => container.querySelector('[data-mood="asleep"]')).not.toBeNull();
  });

  it('given filters that match nothing, when shown, then it says what to try', () => {
    render(<ListEmpty filtered>Ningún pedido coincide.</ListEmpty>);

    expect(screen.getByText(esAdmin.listEmpty.filteredHint)).toBeInTheDocument();
  });
});
