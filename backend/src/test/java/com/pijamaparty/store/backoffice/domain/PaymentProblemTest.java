package com.pijamaparty.store.backoffice.domain;

import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.backoffice.domain.PaymentProblem.Payment;
import com.pijamaparty.store.backoffice.domain.PaymentProblem.Said;
import com.pijamaparty.store.platform.domain.Money;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.Test;

class PaymentProblemTest {

    private static final Money TOTAL = Money.of(4_450_000);

    @Test
    void givenNoPaymentsOrOneApproved_whenLookedAt_thenThereIsNoProblem() {
        assertThat(problems()).isEmpty();
        assertThat(problems(said("A", Said.APPROVED))).isEmpty();
    }

    @Test
    void givenTwoApprovedPayments_whenLookedAt_thenItIsADuplicateUntilOneIsRefunded() {
        assertThat(problems(said("A", Said.APPROVED), said("B", Said.APPROVED)))
            .containsExactly(PaymentProblem.DUPLICATE);
        assertThat(problems(said("A", Said.APPROVED), said("B", Said.APPROVED), said("B", Said.REFUNDED)))
            .containsExactly(PaymentProblem.REFUNDED);
    }

    @Test
    void givenTwoApprovedPaymentsAndOnePartlyRefunded_whenLookedAt_thenItIsStillADuplicate() {
        assertThat(problems(said("A", Said.APPROVED), said("B", Said.APPROVED), said("B", Said.PARTIALLY_REFUNDED)))
            .containsExactly(PaymentProblem.DUPLICATE, PaymentProblem.PARTIALLY_REFUNDED);
    }

    @Test
    void givenAPaymentRefundedInPartAndThenTheRest_whenLookedAt_thenItIsOnlyRefunded() {
        assertThat(problems(said("A", Said.APPROVED), said("A", Said.PARTIALLY_REFUNDED), said("A", Said.REFUNDED)))
            .containsExactly(PaymentProblem.REFUNDED);
    }

    @Test
    void givenAPaymentForAnotherAmount_whenLookedAt_thenItIsToldUnlessItWasRefunded() {
        var another = new Payment("A", Said.APPROVED, Optional.of(Money.of(100)));

        assertThat(problems(another)).containsExactly(PaymentProblem.OTHER_AMOUNT);
        assertThat(problems(another, said("A", Said.REFUNDED))).containsExactly(PaymentProblem.REFUNDED);
    }

    @Test
    void givenAnApprovalStoredBeforeTheAmountWas_whenLookedAt_thenNothingIsMadeUp() {
        assertThat(problems(new Payment("A", Said.APPROVED, Optional.empty()))).isEmpty();
    }

    @Test
    void givenAChargeback_whenLookedAt_thenItIsTold() {
        assertThat(problems(said("A", Said.APPROVED), said("A", Said.CHARGED_BACK)))
            .containsExactly(PaymentProblem.CHARGED_BACK);
    }

    @Test
    void givenEveryProblem_whenAskedWhichAreUrgent_thenTheRefundsAreNot() {
        assertThat(Arrays.stream(PaymentProblem.values()).filter(PaymentProblem::isUrgent))
            .containsExactly(PaymentProblem.CHARGED_BACK, PaymentProblem.DUPLICATE, PaymentProblem.OTHER_AMOUNT);
    }

    private static Payment said(String id, Said said) {
        return new Payment(id, said, Optional.of(TOTAL));
    }

    private static Set<PaymentProblem> problems(Payment... payments) {
        return PaymentProblem.of(List.of(payments), TOTAL);
    }
}
