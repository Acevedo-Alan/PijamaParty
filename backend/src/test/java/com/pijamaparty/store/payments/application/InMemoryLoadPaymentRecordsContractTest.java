package com.pijamaparty.store.payments.application;

import com.pijamaparty.store.payments.api.PaymentRecords.OrderPayments;

class InMemoryLoadPaymentRecordsContractTest extends LoadPaymentRecordsContractTest<InMemoryLoadPaymentRecords> {

    private final InMemoryLoadPaymentRecords fake = new InMemoryLoadPaymentRecords();

    @Override
    protected InMemoryLoadPaymentRecords createSubject() {
        return fake;
    }

    @Override
    protected void given(OrderPayments order) {
        fake.holds(order);
    }
}
