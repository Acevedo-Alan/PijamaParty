package com.pijamaparty.store.backoffice.application;

import com.pijamaparty.store.backoffice.domain.PaymentProblem;
import com.pijamaparty.store.backoffice.domain.PaymentProblem.Payment;
import com.pijamaparty.store.backoffice.domain.PaymentProblem.Said;
import com.pijamaparty.store.payments.api.PaymentRecords.PaymentRecord;
import com.pijamaparty.store.platform.domain.Money;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/** T-E3-42: {@link PaymentProblem} over the records of the payments module, for the order detail and the summary. */
final class PaymentProblems {

    private PaymentProblems() {}

    static Set<PaymentProblem> of(List<PaymentRecord> records, Money total) {
        return PaymentProblem.of(records.stream()
            .flatMap(record -> said(record).map(said -> new Payment(record.provider() + ":" + record.paymentId(), said,
                record.amount())).stream())
            .toList(), total);
    }

    private static Optional<Said> said(PaymentRecord record) {
        return switch (record.status()) {
            case APPROVED -> Optional.of(Said.APPROVED);
            case PARTIALLY_REFUNDED -> Optional.of(Said.PARTIALLY_REFUNDED);
            case REFUNDED -> Optional.of(Said.REFUNDED);
            case CHARGED_BACK -> Optional.of(Said.CHARGED_BACK);
            case REJECTED, PENDING, OTHER -> Optional.empty();
        };
    }
}
