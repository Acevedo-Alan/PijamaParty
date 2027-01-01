package com.pijamaparty.store.payments.adapter.out.mercadopago;

import com.pijamaparty.store.payments.api.CardRejection;
import java.util.Map;

/**
 * T-E3-34, T-E3-40: the {@code status_detail} of a failed payment of the Orders API, in the store's words. The same for
 * what the buyer is told and for what is recorded. One it does not know is {@code OTHER}.
 */
final class MercadoPagoRejections {

    private static final Map<String, CardRejection> REJECTIONS = Map.ofEntries(
        Map.entry("insufficient_amount", CardRejection.INSUFFICIENT_FUNDS),
        Map.entry("card_insufficient_amount", CardRejection.INSUFFICIENT_FUNDS),
        Map.entry("bad_filled_card_data", CardRejection.BAD_CARD_DATA),
        Map.entry("required_call_for_authorize", CardRejection.CALL_FOR_AUTHORIZE),
        Map.entry("card_disabled", CardRejection.CARD_DISABLED),
        Map.entry("max_attempts_exceeded", CardRejection.MAX_ATTEMPTS),
        Map.entry("high_risk", CardRejection.HIGH_RISK),
        Map.entry("rejected_by_issuer", CardRejection.ISSUER_REJECTED),
        Map.entry("amount_limit_exceeded", CardRejection.AMOUNT_LIMIT),
        Map.entry("invalid_installments", CardRejection.INSTALLMENTS),
        Map.entry("processing_error", CardRejection.PROCESSING_ERROR),
        Map.entry("invalid_card_token", CardRejection.INVALID_CARD_TOKEN));

    private MercadoPagoRejections() {}

    static CardRejection of(String statusDetail) {
        return REJECTIONS.getOrDefault(statusDetail, CardRejection.OTHER);
    }
}
