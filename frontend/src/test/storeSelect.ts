import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/** Chooses an option of the store's own select (StoreSelect, T-E7-159) by what it says. */
export async function chooseOption(field: HTMLElement, option: string) {
  await userEvent.click(field);
  await userEvent.click(screen.getByRole('option', { name: option }));
}
