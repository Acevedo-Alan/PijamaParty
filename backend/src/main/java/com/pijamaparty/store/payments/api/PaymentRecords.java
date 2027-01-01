package com.pijamaparty.store.payments.api;

import com.pijamaparty.store.platform.domain.Money;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

/**
 * UC-18, UC-33 (T-E3-40): what the providers said of the payments of an order, for the back office. Run as the
 * administrator, in its transaction; Row Level Security shows nothing to a buyer (RNF-27).
 */
public interface PaymentRecords {

    /** Of one order, oldest first; empty when no provider said anything yet. */
    List<PaymentRecord> ofOrder(long orderNumber);

    /**
     * The orders with something to look at since then: a refund, a chargeback, more than one approved payment or one
     * approved for another amount. The latest first, each with all its records.
     */
    List<OrderPayments> toReview(Instant since);

    /**
     * @param paymentId the provider's id of the payment: the records of one payment share it
     * @param rejection why it was rejected; empty when it was not, or it was recorded before T-E3-40
     * @param amount    empty when it was recorded before T-E3-40
     * @param at        when the store learnt it
     */
    record PaymentRecord(PaymentProvider provider, String paymentId, Status status, Optional<CardRejection> rejection,
                         Optional<Money> amount, Instant at) {

        public PaymentRecord {
            Objects.requireNonNull(provider, "provider");
            Objects.requireNonNull(paymentId, "paymentId");
            Objects.requireNonNull(status, "status");
            Objects.requireNonNull(rejection, "rejection");
            Objects.requireNonNull(amount, "amount");
            Objects.requireNonNull(at, "at");
        }
    }

    /** @param expected what the order costs, the amount its payment was opened for */
    record OrderPayments(UUID orderId, long orderNumber, Money expected, List<PaymentRecord> records) {

        public OrderPayments {
            Objects.requireNonNull(orderId, "orderId");
            Objects.requireNonNull(expected, "expected");
            records = List.copyOf(records);
        }
    }

    /** {@code OTHER}: a status the store does not tell apart. */
    enum Status {
        APPROVED,
        REJECTED,
        PENDING,
        OTHER,
        PARTIALLY_REFUNDED,
        REFUNDED,
        CHARGED_BACK
    }
}
