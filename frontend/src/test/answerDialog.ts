import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/** T-E8-53: presses a button of the panel's question once it opens, which must have that title. */
export async function answerDialog(title: string, button: string): Promise<void> {
  const dialog = await screen.findByRole('alertdialog', { name: title });
  await userEvent.click(within(dialog).getByRole('button', { name: button }));
}
