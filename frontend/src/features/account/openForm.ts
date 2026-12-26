/** The navigation state of a link that opens the page with its form ready (T-E7-127): "Agregar teléfono", "Agregar dirección". */
export const OPEN_FORM = { openForm: true } as const;

export function asksToOpenForm(state: unknown): boolean {
  return typeof state === 'object' && state !== null && 'openForm' in state && state.openForm === true;
}
