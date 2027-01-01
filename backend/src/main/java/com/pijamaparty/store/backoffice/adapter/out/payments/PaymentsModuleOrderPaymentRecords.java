package com.pijamaparty.store.backoffice.adapter.out.payments;

import com.pijamaparty.store.backoffice.application.OrderPaymentRecords;
import com.pijamaparty.store.payments.api.PaymentRecords;
import com.pijamaparty.store.payments.api.PaymentRecords.OrderPayments;
import com.pijamaparty.store.payments.api.PaymentRecords.PaymentRecord;
import java.time.Instant;
import java.util.List;
import org.springframework.stereotype.Component;

/** Asks the public API of the payments module, in the caller's transaction. */
@Component
class PaymentsModuleOrderPaymentRecords implements OrderPaymentRecords {

    private final PaymentRecords records;

    PaymentsModuleOrderPaymentRecords(PaymentRecords records) {
        this.records = records;
    }

    @Override
    public List<PaymentRecord> ofOrder(long orderNumber) {
        return records.ofOrder(orderNumber);
    }

    @Override
    public List<OrderPayments> toReview(Instant since) {
        return records.toReview(since);
    }
}
