package com.pijamaparty.store.payments.adapter.out.mercadopago;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;
import java.util.Optional;

/** The {@code transactions} of an order of MercadoPago's Orders API: the store creates one payment in each order. */
record MercadoPagoTransactions(List<Payment> payments) {

    /** The reason of the order's payment, in MercadoPago's words; empty when it has none. */
    Optional<String> firstStatusDetail() {
        return payments == null || payments.isEmpty()
            ? Optional.empty()
            : Optional.ofNullable(payments.getFirst().statusDetail());
    }

    record Payment(@JsonProperty("status_detail") String statusDetail) {}
}
