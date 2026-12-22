import { EMPTY_FORM, FORM_FIELDS, isProvince, type PaymentProvider, type ShippingForm } from './checkoutForm.ts';

const KEY = 'pijamaparty.checkout.draft';

/** What the checkout keeps in the tab until the order is placed (T-E3-38). The form always comes without the DNI. */
export interface CheckoutDraft {
  form: ShippingForm;
  /** The saved address the order goes to (UC-21); its fields are then not kept, the address book has them. */
  addressId: string | null;
  provider: PaymentProvider;
}

/**
 * Keeps the draft in sessionStorage, which lives as long as the tab and is never sent anywhere. The DNI is left out
 * (R-05). A browser that refuses the storage only loses the draft.
 */
export function keepCheckoutDraft({ form, addressId, provider }: CheckoutDraft): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ form: { ...form, nationalId: undefined }, addressId, provider }));
  } catch {
    // Storage blocked or full: a reload then starts from an empty form.
  }
}

/** The order was placed, or the account was left: nothing of the buyer stays in the tab. */
export function forgetCheckoutDraft(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Storage blocked: there is no draft either.
  }
}

/** The kept draft, or null without one; anything in it that is not a value of the form is left empty. */
export function keptCheckoutDraft(): CheckoutDraft | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as {
      form?: Record<string, unknown>;
      addressId?: unknown;
      provider?: unknown;
    } | null;
    if (kept === null || typeof kept !== 'object') {
      return null;
    }
    const form: ShippingForm = { ...EMPTY_FORM };
    for (const field of FORM_FIELDS) {
      const value = kept.form?.[field];
      if (typeof value !== 'string' || field === 'nationalId') {
        continue;
      }
      if (field === 'province') {
        form.province = isProvince(value) ? value : '';
      } else {
        form[field] = value;
      }
    }
    return {
      form,
      addressId: typeof kept.addressId === 'string' ? kept.addressId : null,
      provider: kept.provider === 'MODO' ? 'MODO' : 'MERCADOPAGO',
    };
  } catch {
    return null;
  }
}
