package com.pijamaparty.store.backoffice.adapter.out.payments;

import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.TestcontainersConfiguration;
import com.pijamaparty.store.backoffice.application.OrderPaymentRecords;
import com.pijamaparty.store.backoffice.application.OrderPaymentRecordsContractTest;
import com.pijamaparty.store.payments.api.PaymentRecords.OrderPayments;
import com.pijamaparty.store.payments.api.PaymentRecords.PaymentRecord;
import com.pijamaparty.store.platform.domain.Actor;
import com.pijamaparty.store.platform.domain.Money;
import com.pijamaparty.store.platform.domain.UserId;
import com.pijamaparty.store.platform.persistence.CurrentActor;
import com.pijamaparty.store.platform.testing.ApiTest;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;

/** As the administrator, in its own transaction, so Row Level Security applies as in production (RNF-27). */
@ApiTest
class PaymentsModuleOrderPaymentRecordsContractTest extends OrderPaymentRecordsContractTest<OrderPaymentRecords> {

    private final PaymentsModuleOrderPaymentRecords adapter;
    private final TransactionTemplate transactions;
    private final JdbcTemplate owner;

    PaymentsModuleOrderPaymentRecordsContractTest(PaymentsModuleOrderPaymentRecords adapter, PlatformTransactionManager transactionManager,
        PostgreSQLContainer<?> postgres) {
        this.adapter = adapter;
        this.transactions = new TransactionTemplate(transactionManager);
        this.owner = new JdbcTemplate(new DriverManagerDataSource(postgres.getJdbcUrl(), "tienda_owner",
            TestcontainersConfiguration.OWNER_PASSWORD));
    }

    @Override
    protected OrderPaymentRecords createSubject() {
        return as(Actor.admin(UserId.of(UUID.randomUUID())));
    }

    private OrderPaymentRecords as(Actor actor) {
        return new OrderPaymentRecords() {
            @Override
            public List<PaymentRecord> ofOrder(long orderNumber) {
                return CurrentActor.callAs(actor, () -> transactions.execute(status -> adapter.ofOrder(orderNumber)));
            }

            @Override
            public List<OrderPayments> toReview(Instant since) {
                return CurrentActor.callAs(actor, () -> transactions.execute(status -> adapter.toReview(since)));
            }
        };
    }

    @Override
    protected void given(OrderPayments order) {
        owner.update("""
            insert into payment (id, order_id, order_number, provider, amount_cents, status, created_at, updated_at)
            values (gen_random_uuid(), ?, ?, 'MERCADOPAGO', ?, 'PENDING', now(), now())
            """, order.orderId(), order.orderNumber(), order.expected().cents());
        order.records().forEach(said -> owner.update("""
            insert into payment_event (provider, external_payment_id, status, reason, amount_cents, order_number,
                                       received_at)
            values (?, ?, ?, ?, ?, ?, ?)
            """, said.provider().name(), said.paymentId(), said.status().name(),
            said.rejection().map(Enum::name).orElse(null), said.amount().map(Money::cents).orElse(null),
            order.orderNumber(), said.at().atOffset(ZoneOffset.UTC)));
    }

    @Test
    void givenABuyer_whenAskingForThePayments_thenRowLevelSecurityHidesThem() {
        givenSeveralAttempts_whenTheOrdersAreAsked_thenTheyComeOldestFirstWithWhatIsKnownOfEach();
        var buyer = as(Actor.customer(UserId.of(UUID.randomUUID()), Optional.empty(), Optional.empty()));

        assertThat(buyer.ofOrder(1001)).isEmpty();
        assertThat(buyer.toReview(NOW.minusSeconds(1_000))).isEmpty();
    }

    @AfterEach
    void cleanUp() {
        owner.execute("truncate payment_event, payment_checkout, payment");
    }
}
