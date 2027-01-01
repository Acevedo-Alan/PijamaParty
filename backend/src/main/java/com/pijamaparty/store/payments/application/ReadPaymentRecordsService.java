package com.pijamaparty.store.payments.application;

import com.pijamaparty.store.payments.api.PaymentRecords;
import java.time.Instant;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** UC-18, UC-33 (T-E3-40). Joins the back office's read transaction. */
@Service
class ReadPaymentRecordsService implements PaymentRecords {

    private final LoadPaymentRecords records;

    ReadPaymentRecordsService(LoadPaymentRecords records) {
        this.records = records;
    }

    @Override
    @Transactional(readOnly = true)
    public List<PaymentRecord> ofOrder(long orderNumber) {
        return records.ofOrder(orderNumber);
    }

    @Override
    @Transactional(readOnly = true)
    public List<OrderPayments> toReview(Instant since) {
        return records.toReview(since);
    }
}
