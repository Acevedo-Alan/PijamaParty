package com.pijamaparty.store.backoffice.application;

import com.pijamaparty.store.payments.api.PaymentRecords.OrderPayments;

class InMemoryOrderPaymentRecordsContractTest extends OrderPaymentRecordsContractTest<InMemoryOrderPaymentRecords> {

    private final InMemoryOrderPaymentRecords fake = new InMemoryOrderPaymentRecords();

    @Override
    protected InMemoryOrderPaymentRecords createSubject() {
        return fake;
    }

    @Override
    protected void given(OrderPayments order) {
        fake.holds(order);
    }
}
