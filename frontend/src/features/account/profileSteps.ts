import type { Customer } from './accountApi.ts';
import type { SavedAddress } from './addressBookApi.ts';

/** What "Completá tu perfil" asks for (T-E7-127), in the order it lists it. */
export type ProfileStep = 'email' | 'phone' | 'address';

export interface ProfileProgress {
  steps: { step: ProfileStep; done: boolean }[];
  done: number;
  total: number;
}

/** The email is always done: nobody signs in without having confirmed it (UC-19, UC-27, UC-28). */
export function profileProgress(customer: Customer, addresses: readonly SavedAddress[]): ProfileProgress {
  const steps: ProfileProgress['steps'] = [
    { step: 'email', done: true },
    { step: 'phone', done: customer.phone !== null },
    { step: 'address', done: addresses.some((address) => address.primary) },
  ];
  return { steps, done: steps.filter(({ done }) => done).length, total: steps.length };
}
