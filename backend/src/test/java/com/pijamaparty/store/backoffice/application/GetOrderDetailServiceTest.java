package com.pijamaparty.store.backoffice.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.backoffice.application.GetOrderDetail.Query;
import com.pijamaparty.store.backoffice.application.GetOrderDetail.Result;
import com.pijamaparty.store.backoffice.domain.OrderAlert;
import com.pijamaparty.store.ordering.api.AdminOrderDetails.AdminOrder;
import com.pijamaparty.store.ordering.api.AdminOrderDetails.Buyer;
import com.pijamaparty.store.ordering.api.AdminOrderDetails.Status;
import com.pijamaparty.store.ordering.api.OrderWithdrawals.ActiveWithdrawal;
import com.pijamaparty.store.ordering.api.PaidOrders.Address;
import com.pijamaparty.store.ordering.api.PaidOrders.Line;
import com.pijamaparty.store.payments.api.CardRejection;
import com.pijamaparty.store.payments.api.PaymentProvider;
import com.pijamaparty.store.payments.api.PaymentRecords;
import com.pijamaparty.store.payments.api.PaymentRecords.OrderPayments;
import com.pijamaparty.store.payments.api.PaymentRecords.PaymentRecord;
import com.pijamaparty.store.platform.domain.Actor;
import com.pijamaparty.store.platform.domain.Money;
import com.pijamaparty.store.platform.domain.UserId;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class GetOrderDetailServiceTest {

    private static final Instant NOW = Instant.parse("2026-10-13T18:00:00Z");
    private static final Actor ADMIN = Actor.admin(UserId.of(UUID.randomUUID()));

    private final InMemoryOrderDetails orders = new InMemoryOrderDetails();
    private final InMemoryBuyerEmails emails = new InMemoryBuyerEmails();
    private final InMemoryOrderPaymentRecords payments = new InMemoryOrderPaymentRecords();
    private final InMemoryWithdrawalRequests withdrawals = new InMemoryWithdrawalRequests();
    private final GetOrderDetailService service = new GetOrderDetailService(orders, emails, withdrawals, payments);

    @Test
    void givenAnOrderBeingWithdrawn_whenTheAdministratorOpensTheDetail_thenTheRequestShowsWithItsAlertFirst() {
        AdminOrder order = order(false);
        orders.add(order);
        emails.failed(order.orderId());
        var withdrawal = new ActiveWithdrawal(UUID.randomUUID(), "ARR-7K2M9QXZ", true, NOW);
        withdrawals.requested(order.orderId(), withdrawal);

        assertThat(service.execute(new Query(ADMIN, order.orderId()))).isEqualTo(new Result.Found(order,
            Optional.of(withdrawal), List.of(), List.of(OrderAlert.WITHDRAWAL_REQUESTED, OrderAlert.BUYER_EMAIL_FAILED)));
    }

    @Test
    void givenAnOrderWhoseBuyersEmailFailed_whenTheAdministratorOpensTheDetail_thenAnAlertShowsWithThePhone() {
        AdminOrder order = order(false);
        orders.add(order);
        emails.failed(order.orderId());

        assertThat(service.execute(new Query(ADMIN, order.orderId())))
            .isEqualTo(new Result.Found(order, Optional.empty(), List.of(), List.of(OrderAlert.BUYER_EMAIL_FAILED)));
        assertThat(order.buyer().phone()).isEqualTo("3425551234");
    }

    @Test
    void givenAnOrderWithABouncedEmail_whenTheAdministratorOpensTheDetail_thenAnAlertShowsWithThePhone() {
        AdminOrder order = order(false);
        orders.add(order);
        emails.bounced(order.orderId());

        assertThat(service.execute(new Query(ADMIN, order.orderId())))
            .isEqualTo(new Result.Found(order, Optional.empty(), List.of(), List.of(OrderAlert.BUYER_EMAIL_BOUNCED)));
        assertThat(order.buyer().phone()).isEqualTo("3425551234");
    }

    @Test
    void givenAnOrderPaidAfterItExpired_whenTheAdministratorOpensTheDetail_thenItIsToBeRefunded() {
        AdminOrder order = order(true);
        orders.add(order);

        assertThat(service.execute(new Query(ADMIN, order.orderId())))
            .isEqualTo(new Result.Found(order, Optional.empty(), List.of(), List.of(OrderAlert.PAID_AFTER_CLOSING)));
    }

    @Test
    void givenAnOrderWithoutProblems_whenOpened_thenItHasNoAlerts() {
        AdminOrder order = order(false);
        orders.add(order);

        assertThat(service.execute(new Query(ADMIN, order.orderId())))
            .isEqualTo(new Result.Found(order, Optional.empty(), List.of(), List.of()));
    }

    @Test
    void givenTwoRejectedCardsAndAChargeback_whenOpened_thenEachAttemptShowsWithItsReasonAndTheAlertToo() {
        AdminOrder order = order(false);
        orders.add(order);
        var risky = record("A", PaymentRecords.Status.REJECTED, Optional.of(CardRejection.HIGH_RISK), 0);
        var approved = record("B", PaymentRecords.Status.APPROVED, Optional.empty(), 60);
        var disputed = record("B", PaymentRecords.Status.CHARGED_BACK, Optional.empty(), 120);
        payments.holds(new OrderPayments(order.orderId(), order.number(), order.total(),
            List.of(risky, approved, disputed)));

        assertThat(service.execute(new Query(ADMIN, order.orderId()))).isEqualTo(new Result.Found(order,
            Optional.empty(), List.of(risky, approved, disputed), List.of(OrderAlert.CHARGED_BACK)));
    }

    private static PaymentRecord record(String id, PaymentRecords.Status status, Optional<CardRejection> rejection,
                                        int seconds) {
        return new PaymentRecord(PaymentProvider.MERCADOPAGO, id, status, rejection, Optional.of(Money.of(2_300_000)),
            NOW.plusSeconds(seconds));
    }

    @Test
    void givenNoSuchOrder_whenOpened_thenItIsNotFound() {
        assertThat(service.execute(new Query(ADMIN, UUID.randomUUID()))).isEqualTo(new Result.NotFound());
    }

    @Test
    void givenSomeoneButTheAdministrator_whenOpeningAnOrder_thenItIsForbidden() {
        AdminOrder order = order(false);
        orders.add(order);

        assertThat(service.execute(new Query(Actor.system(), order.orderId()))).isEqualTo(new Result.Forbidden());
    }

    private static AdminOrder order(boolean paidAfterClosing) {
        return new AdminOrder(UUID.randomUUID(), 1001, paidAfterClosing ? Status.EXPIRED : Status.PAID,
            paidAfterClosing ? List.of() : List.of(Status.PREPARING, Status.CANCELLED), NOW, NOW, Optional.empty(),
            new Buyer("Ana María", "Pérez", "ana@example.com", "3425551234", "12345678"),
            new Address("San Martín", "1234", Optional.empty(), Optional.empty(), "Santa Fe", "SANTA_FE", "S3000ABC"),
            List.of(new Line("Pijama Luna", "PL-M-ROSA", "M", "Rosa", 1, Money.of(2_000_000), Money.of(2_000_000))),
            Money.of(2_000_000), Money.zero(), Optional.empty(), Money.of(300_000), Money.of(2_300_000),
            "MERCADOPAGO", Optional.empty(), paidAfterClosing);
    }
}
