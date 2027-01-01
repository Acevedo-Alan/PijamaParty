package com.pijamaparty.store.backoffice.application;

import com.pijamaparty.store.payments.api.PaymentRecords.OrderPayments;
import com.pijamaparty.store.payments.api.PaymentRecords.PaymentRecord;
import java.time.Instant;
import java.util.List;

/** Outbound read port (UC-18, UC-33, T-E3-40): what the providers said of the payments of the orders. */
public interface OrderPaymentRecords {

    /** Oldest first. */
    List<PaymentRecord> ofOrder(long orderNumber);

    /** The orders whose payments may have a problem the store learnt of since then, the latest first. */
    List<OrderPayments> toReview(Instant since);
}
