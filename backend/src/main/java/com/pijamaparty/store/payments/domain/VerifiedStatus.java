package com.pijamaparty.store.payments.domain;

/**
 * UC-15: what the provider says of a payment, once translated by its adapter. The store acts on the first three only: a
 * refund or a chargeback is done at the provider and changes neither the order nor the stock, it is told apart so the
 * back office warns about it (T-E3-40).
 */
public enum VerifiedStatus {
    APPROVED,
    REJECTED,
    PENDING,
    OTHER,
    PARTIALLY_REFUNDED,
    REFUNDED,
    /** The buyer disputed the charge with its bank. */
    CHARGED_BACK
}
