package com.pijamaparty.store.payments.application;

import com.pijamaparty.store.payments.api.PaymentRecords.OrderPayments;
import com.pijamaparty.store.payments.api.PaymentRecords.PaymentRecord;
import java.time.Instant;
import java.util.List;

/** Outbound read port of {@link com.pijamaparty.store.payments.api.PaymentRecords} (UC-18, UC-33, T-E3-40). */
public interface LoadPaymentRecords {

    /** Oldest first. */
    List<PaymentRecord> ofOrder(long orderNumber);

    /** The latest order first, each with its records oldest first. */
    List<OrderPayments> toReview(Instant since);
}
