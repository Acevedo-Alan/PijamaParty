/** The two things of "Perfil" that are edited in a panel. */
export type ProfileForm = 'phone' | 'address';

/** The navigation state of a link that opens "Perfil" with a form ready (T-E7-127): "Agregar teléfono", "Agregar dirección". */
export function openForm(form: ProfileForm) {
  return { openForm: form };
}

export function asksToOpenForm(state: unknown, form: ProfileForm): boolean {
  return typeof state === 'object' && state !== null && 'openForm' in state && state.openForm === form;
}
