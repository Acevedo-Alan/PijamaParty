package com.pijamaparty.store.payments.api;

/**
 * UC-14 (T-E3-29, T-E3-34): why a card was rejected, in the store's words; the storefront says each one plainly. The
 * reasons MercadoPago's Orders API tells apart (T-E3-34): it reports a mistyped security code or expiry date as card
 * data, and has no duplicate-payment reason.
 */
public enum CardRejection {
    INSUFFICIENT_FUNDS,
    /** A card detail was mistyped. */
    BAD_CARD_DATA,
    /** The bank asks the buyer to authorize the payment with it. */
    CALL_FOR_AUTHORIZE,
    CARD_DISABLED,
    MAX_ATTEMPTS,
    /** The provider stopped the payment for security: another card right away may be stopped too (T-E3-40). */
    HIGH_RISK,
    /** The bank did not authorize it, without saying why. */
    ISSUER_REJECTED,
    /** The amount is over the card's limit. */
    AMOUNT_LIMIT,
    /** The card does not take that number of installments. */
    INSTALLMENTS,
    /** The provider failed while processing it. */
    PROCESSING_ERROR,
    /** The card token was refused (expired, already used): the card has to be typed again. */
    INVALID_CARD_TOKEN,
    OTHER
}
