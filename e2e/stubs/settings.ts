/**
 * The values the stubs, the tests and the backend's e2e profile share
 * (backend/src/test/resources/config/application-e2e.yml). Test-only credentials: nothing here is a real secret.
 */
export const STOREFRONT_URL = 'http://localhost:4173';
/** T-E6-02: the production Caddy image in front of the same backend, for the Lighthouse run (lighthouse/). */
export const CADDY_HTTPS_PORT = 8443;
export const CADDY_URL = `https://localhost:${String(CADDY_HTTPS_PORT)}`;
export const BACKEND_URL = 'http://localhost:8080';
export const MERCADOPAGO_STUB_PORT = 8091;
export const RESEND_STUB_PORT = 8092;
export const CLOCK_CONTROL_URL = 'http://127.0.0.1:8093';

export const MERCADOPAGO_ACCESS_TOKEN = 'e2e-access-token';
export const MERCADOPAGO_WEBHOOK_SECRET = 'e2e-webhook-secret';
/** T-E3-34: the URL of the application's Webhooks in MercadoPago's panel; the Orders API sends no notification_url. */
export const MERCADOPAGO_WEBHOOK_URL = `${BACKEND_URL}/api/payments/mercadopago/webhook`;
export const RESEND_API_KEY = 'e2e-resend-key';

/** T-E3-40: the reasons (`status_detail`) the MercadoPago stub refuses a card for; the last is one nobody knows. */
export const E2E_CARD_REFUSALS = [
  'insufficient_amount',
  'bad_filled_card_data',
  'required_call_for_authorize',
  'card_disabled',
  'max_attempts_exceeded',
  'high_risk',
  'rejected_by_issuer',
  'amount_limit_exceeded',
  'invalid_installments',
  'processing_error',
  'invalid_card_token',
  'something_new',
] as const;
export type CardRefusal = (typeof E2E_CARD_REFUSALS)[number];

/**
 * T-E3-31, T-E3-40: the card tokens the fake card form (support/mercadoPagoSdk.ts) hands out: an approved card, and
 * this prefix before the reason a card is refused for.
 */
export const E2E_APPROVED_CARD = 'e2e-card-approved';
export const E2E_REFUSED_CARD = 'e2e-card-refused-';

export const ADMIN_EMAIL = 'admin@pijamaparty.test';
export const ADMIN_PASSWORD = 'e2e-admin-password';
