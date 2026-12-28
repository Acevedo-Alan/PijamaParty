/** Leaves the store for the payment provider's checkout. Its own module so tests can watch it. */
export function goToPayment(paymentUrl: string): void {
  window.location.assign(paymentUrl);
}

/** Loads the page again (T-E7-149): the only way to ask for MercadoPago's script once more after it failed. */
export function reloadPage(): void {
  window.location.reload();
}
