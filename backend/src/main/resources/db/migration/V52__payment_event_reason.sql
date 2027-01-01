-- T-E3-40 (UC-14, UC-15, UC-18): what the back office shows of each payment attempt. Until now a notification said only
-- REJECTED, and a refund and a chargeback were both OTHER. Owned by the payments module.
-- No personal or card data: a code of the store's own list and an amount, never the provider's text, the card or the
-- buyer. The rows that exist keep their values, with both columns empty: their reason was never stored.
-- Who reads and writes does not change: the policies and the revoked permissions of V22 cover the new columns.

ALTER TABLE payment_event
    -- Why the provider rejected the payment (CardRejection). Empty when it did not, or did not say.
    ADD COLUMN reason       TEXT,
    -- The amount the provider reported, in cents: tells a charge for another amount.
    ADD COLUMN amount_cents BIGINT,
    DROP CONSTRAINT payment_event_status_ck,
    ADD CONSTRAINT payment_event_status_ck CHECK (status IN (
        'APPROVED', 'REJECTED', 'PENDING', 'OTHER', 'PARTIALLY_REFUNDED', 'REFUNDED', 'CHARGED_BACK')),
    ADD CONSTRAINT payment_event_reason_ck CHECK (reason IS NULL OR (status = 'REJECTED' AND reason IN (
        'INSUFFICIENT_FUNDS', 'BAD_CARD_DATA', 'CALL_FOR_AUTHORIZE', 'CARD_DISABLED', 'MAX_ATTEMPTS', 'HIGH_RISK',
        'ISSUER_REJECTED', 'AMOUNT_LIMIT', 'INSTALLMENTS', 'PROCESSING_ERROR', 'INVALID_CARD_TOKEN', 'OTHER'))),
    ADD CONSTRAINT payment_event_amount_cents_ck CHECK (amount_cents IS NULL OR amount_cents > 0);

-- The back office reads the attempts of one order.
CREATE INDEX payment_event_order_number_idx ON payment_event (order_number);
