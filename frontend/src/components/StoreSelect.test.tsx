import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { es } from '../i18n/es.ts';
import { chooseOption } from '../test/storeSelect.ts';
import { StoreSelect } from './StoreSelect.tsx';

const PROVINCES = [
  { value: 'CORDOBA', label: 'Córdoba' },
  { value: 'CORRIENTES', label: 'Corrientes' },
  { value: 'SANTA_FE', label: 'Santa Fe' },
  { value: 'SALTA', label: 'Salta' },
] as const;
type Province = (typeof PROVINCES)[number]['value'];

function Field({ onChange = vi.fn(), autofill = false }: { onChange?: (value: Province) => void; autofill?: boolean }) {
  const [value, setValue] = useState<Province | ''>('');
  return (
    <form>
      <label htmlFor="province">Provincia</label>
      <StoreSelect
        id="province"
        title="Provincia"
        placeholder="Elegí tu provincia"
        options={PROVINCES}
        value={value}
        onChange={(next) => {
          setValue(next);
          onChange(next);
        }}
        {...(autofill ? { autofill: { name: 'province', token: 'address-level1' } } : {})}
      />
    </form>
  );
}

const field = () => screen.getByRole('combobox', { name: 'Provincia' });
const active = () => document.getElementById(document.activeElement?.getAttribute('aria-activedescendant') ?? '')?.textContent;

describe('store select (T-E7-159)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('given options, when one is pressed, then the field says it, it is marked and the menu closes', async () => {
    const onChange = vi.fn();
    render(<Field onChange={onChange} />);
    expect(field()).toHaveTextContent('Elegí tu provincia');
    expect(field()).toHaveAttribute('aria-expanded', 'false');

    await chooseOption(field(), 'Santa Fe');

    expect(onChange).toHaveBeenCalledExactlyOnceWith('SANTA_FE');
    expect(field()).toHaveTextContent('Santa Fe');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    await userEvent.click(field());
    expect(screen.getByRole('option', { name: 'Santa Fe' })).toHaveAttribute('aria-selected', 'true');
  });

  it('given the keyboard, when the arrows, Home, End, Enter and Escape are pressed, then they open, move, choose and close, with the focus on the field', async () => {
    const onChange = vi.fn();
    render(<Field onChange={onChange} />);
    await userEvent.tab();
    expect(field()).toHaveFocus();

    await userEvent.keyboard('{ArrowDown}');
    expect(active()).toBe('Córdoba');
    await userEvent.keyboard('{ArrowDown}');
    expect(active()).toBe('Corrientes');
    await userEvent.keyboard('{End}{ArrowDown}');
    expect(active()).toBe('Salta');
    await userEvent.keyboard('{Home}');
    expect(active()).toBe('Córdoba');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.keyboard('{Enter}{ArrowDown}{Enter}');

    expect(onChange).toHaveBeenCalledExactlyOnceWith('CORRIENTES');
    expect(field()).toHaveFocus();
  });

  it('given typed letters, when they start an option, accents aside, then it goes to it', async () => {
    render(<Field />);
    await userEvent.tab();

    await userEvent.keyboard('sal');
    expect(active()).toBe('Salta');
    await userEvent.keyboard('{Enter}');

    expect(field()).toHaveTextContent('Salta');
  });

  it('given an open menu, when the focus leaves the field, then it closes', async () => {
    render(<><Field /><button type="button">Otro</button></>);
    await userEvent.click(field());

    await userEvent.click(screen.getByRole('button', { name: 'Otro' }));

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('given a phone, when the field is pressed, then the options come in a sheet, which gives the focus back', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('859px'), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    render(<Field />);

    await userEvent.click(field());

    expect(screen.getByRole('dialog', { name: 'Provincia' })).toBeInTheDocument();
    expect(screen.getByRole('listbox')).toHaveFocus();
    expect(screen.getByRole('button', { name: es.select.close })).toBeInTheDocument();
    await userEvent.keyboard('{ArrowDown}{Enter}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(field()).toHaveTextContent('Corrientes');
    expect(field()).toHaveFocus();
  });

  it('given a saved address, when the browser fills the field, then its province is chosen; nobody else finds that native field', () => {
    const { container } = render(<Field autofill />);
    const native = container.querySelector<HTMLSelectElement>('select[name="province"]');
    expect(native).toHaveAttribute('autocomplete', 'address-level1');
    expect(native).toHaveAttribute('aria-hidden', 'true');

    fireEvent.change(native as HTMLSelectElement, { target: { value: 'SANTA_FE' } });

    expect(field()).toHaveTextContent('Santa Fe');
  });
});
