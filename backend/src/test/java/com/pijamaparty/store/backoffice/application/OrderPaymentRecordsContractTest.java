package com.pijamaparty.store.backoffice.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.payments.api.CardRejection;
import com.pijamaparty.store.payments.api.PaymentProvider;
import com.pijamaparty.store.payments.api.PaymentRecords.OrderPayments;
import com.pijamaparty.store.payments.api.PaymentRecords.PaymentRecord;
import com.pijamaparty.store.payments.api.PaymentRecords.Status;
import com.pijamaparty.store.platform.domain.Money;
import com.pijamaparty.store.platform.testing.ContractTest;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Contract of {@link OrderPaymentRecords} (UC-18, UC-33, T-E3-40). */
public abstract class OrderPaymentRecordsContractTest<T extends OrderPaymentRecords> extends ContractTest<T> {

    protected static final Instant NOW = Instant.parse("2026-10-15T15:00:00Z");
    private static final Money TOTAL = Money.of(2_300_000);

    /** The providers said this of the payments of an order. */
    protected abstract void given(OrderPayments order);

    @Test
    protected void givenSeveralAttempts_whenTheOrdersAreAsked_thenTheyComeOldestFirstWithWhatIsKnownOfEach() {
        var old = new PaymentRecord(PaymentProvider.MERCADOPAGO, "A", Status.REJECTED, Optional.empty(),
            Optional.empty(), NOW.minusSeconds(120));
        var risky = new PaymentRecord(PaymentProvider.MERCADOPAGO, "B", Status.REJECTED,
            Optional.of(CardRejection.HIGH_RISK), Optional.of(TOTAL), NOW.minusSeconds(60));
        var approved = said("C", Status.APPROVED, TOTAL, NOW);
        given(order(1001, approved, risky, old));
        given(order(1002, said("D", Status.APPROVED, TOTAL, NOW)));

        assertThat(subject.ofOrder(1001)).containsExactly(old, risky, approved);
        assertThat(subject.ofOrder(9999)).isEmpty();
    }

    @Test
    void givenOrdersWithAndWithoutSomethingToLookAt_whenAskedToReview_thenOnlyThoseComeTheLatestFirst() {
        var refunded = order(1001, said("A", Status.APPROVED, TOTAL, NOW.minusSeconds(500)),
            said("A", Status.REFUNDED, TOTAL, NOW.minusSeconds(400)));
        var twice = order(1002, said("B", Status.APPROVED, TOTAL, NOW.minusSeconds(300)),
            said("C", Status.APPROVED, TOTAL, NOW.minusSeconds(200)));
        var otherAmount = order(1003, said("D", Status.APPROVED, Money.of(100), NOW.minusSeconds(100)));
        given(refunded);
        given(twice);
        given(otherAmount);
        given(order(1004, said("E", Status.APPROVED, TOTAL, NOW)));
        given(order(1005, said("F", Status.REJECTED, TOTAL, NOW), said("G", Status.REJECTED, TOTAL, NOW)));

        assertThat(subject.toReview(NOW.minus(Duration.ofDays(1)))).containsExactly(otherAmount, twice, refunded);
    }

    @Test
    void givenAChargebackOfAnOldPayment_whenAskedToReview_thenItsDateIsWhatCounts() {
        var disputed = order(1001, said("A", Status.APPROVED, TOTAL, NOW.minus(Duration.ofDays(60))),
            said("A", Status.CHARGED_BACK, TOTAL, NOW.minus(Duration.ofDays(2))));
        given(disputed);

        assertThat(subject.toReview(NOW.minus(Duration.ofDays(3)))).containsExactly(disputed);
        assertThat(subject.toReview(NOW.minus(Duration.ofDays(1)))).isEmpty();
    }

    private static OrderPayments order(long number, PaymentRecord... records) {
        return new OrderPayments(UUID.randomUUID(), number, TOTAL, List.of(records));
    }

    private static PaymentRecord said(String id, Status status, Money amount, Instant at) {
        return new PaymentRecord(PaymentProvider.MERCADOPAGO, id, status, Optional.empty(), Optional.of(amount), at);
    }
}
