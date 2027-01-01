package com.pijamaparty.store.backoffice.domain;

import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.backoffice.domain.OrderAlert.BuyerEmailProblem;
import java.util.EnumSet;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.Test;

class OrderAlertTest {

    @Test
    void givenAnOrderWithoutProblems_whenItsAlertsAreAskedFor_thenThereAreNone() {
        assertThat(OrderAlert.of(false, Set.of(), false, Optional.empty())).isEmpty();
    }

    @Test
    void givenAWithdrawalAPaymentAfterClosingAndABouncedEmail_whenItsAlertsAreAskedFor_thenTheWithdrawalComesFirst() {
        assertThat(OrderAlert.of(true, Set.of(), true, Optional.of(BuyerEmailProblem.BOUNCED))).containsExactly(
            OrderAlert.WITHDRAWAL_REQUESTED, OrderAlert.PAID_AFTER_CLOSING, OrderAlert.BUYER_EMAIL_BOUNCED);
    }

    @Test
    void givenEveryProblem_whenItsAlertsAreAskedFor_thenTheyAreAllThereMostUrgentFirst() {
        assertThat(OrderAlert.of(true, EnumSet.allOf(PaymentProblem.class), true, Optional.of(BuyerEmailProblem.BOUNCED)))
            .containsExactly(OrderAlert.WITHDRAWAL_REQUESTED, OrderAlert.CHARGED_BACK, OrderAlert.DUPLICATE_PAYMENT,
                OrderAlert.AMOUNT_MISMATCH, OrderAlert.PAYMENT_REFUNDED, OrderAlert.PAYMENT_PARTIALLY_REFUNDED,
                OrderAlert.PAID_AFTER_CLOSING, OrderAlert.BUYER_EMAIL_BOUNCED);
    }

    @Test
    void givenAPaymentAfterClosingAndAFailedEmail_whenItsAlertsAreAskedFor_thenTheRefundComesFirst() {
        assertThat(OrderAlert.of(false, Set.of(), true, Optional.of(BuyerEmailProblem.FAILED)))
            .containsExactly(OrderAlert.PAID_AFTER_CLOSING, OrderAlert.BUYER_EMAIL_FAILED);
    }

    @Test
    void givenOnlyABouncedEmail_whenItsAlertsAreAskedFor_thenTheAdministratorIsToldItBounced() {
        assertThat(OrderAlert.of(false, Set.of(), false, Optional.of(BuyerEmailProblem.BOUNCED)))
            .containsExactly(OrderAlert.BUYER_EMAIL_BOUNCED);
    }

    @Test
    void givenAPaymentAfterClosingAndABouncedEmail_whenItsAlertsAreAskedFor_thenTheRefundComesFirst() {
        assertThat(OrderAlert.of(false, Set.of(), true, Optional.of(BuyerEmailProblem.BOUNCED)))
            .containsExactly(OrderAlert.PAID_AFTER_CLOSING, OrderAlert.BUYER_EMAIL_BOUNCED);
    }

    @Test
    void givenOnlyAFailedEmail_whenItsAlertsAreAskedFor_thenTheAdministratorIsToldToCallTheBuyer() {
        assertThat(OrderAlert.of(false, Set.of(), false, Optional.of(BuyerEmailProblem.FAILED)))
            .containsExactly(OrderAlert.BUYER_EMAIL_FAILED);
    }
}
