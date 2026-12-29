import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/** T-E8-53: presses a button of the panel's question once it opens, which must have that title. */
export async function answerDialog(title: string, button: string, role = 'alertdialog'): Promise<void> {
  const dialog = await screen.findByRole(role, { name: title });
  await userEvent.click(within(dialog).getByRole('button', { name: button }));
}
