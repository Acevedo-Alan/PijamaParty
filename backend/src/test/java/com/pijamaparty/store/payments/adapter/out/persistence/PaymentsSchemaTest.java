package com.pijamaparty.store.payments.adapter.out.persistence;

import static com.pijamaparty.store.platform.testing.RlsPolicyTester.ADMIN;
import static com.pijamaparty.store.platform.testing.RlsPolicyTester.SYSTEM;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pijamaparty.store.TestcontainersConfiguration;
import com.pijamaparty.store.platform.testing.ApiTest;
import com.pijamaparty.store.platform.testing.RlsPolicyTester;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.PlatformTransactionManager;
import org.testcontainers.containers.PostgreSQLContainer;

/**
 * T-E3-01, T-E3-07, T-E3-15, T-E3b-02: the payments schema (V15, V18, V22, V27) enforces the UC-14 and UC-15 rules.
 * Its Row Level Security policies (RNF-27) are {@link PaymentsRowLevelSecurityTest}.
 */
@ApiTest
class PaymentsSchemaTest {

    private static final String INSERT_PAYMENT = """
        insert into payment (id, order_id, order_number, provider, amount_cents, status, checkout_id, checkout_url,
                             external_payment_id, created_at, updated_at)
        values (?, ?, nextval('order_number_seq'), 'MERCADOPAGO', 2100000, ?, ?, ?, ?, now(), now())
        """;

    private static final String INSERT_ATTEMPT = """
        insert into payment_checkout (payment_id, provider, attempt, external_reference, checkout_id, checkout_url,
                                      expires_at, created_at)
        values (?, ?, ?, '1001-1', ?, ?, ?, now())
        """;

    private static final String INSERT_EVENT = """
        insert into payment_event (provider, external_payment_id, status, order_number, received_at)
        values ('MERCADOPAGO', ?, ?, 1001, now())
        """;

    private final RlsPolicyTester rls;
    private final JdbcTemplate owner;

    PaymentsSchemaTest(PlatformTransactionManager transactionManager, JdbcTemplate jdbc,
                       PostgreSQLContainer<?> postgres) {
        this.rls = new RlsPolicyTester(transactionManager, jdbc);
        this.owner = new JdbcTemplate(new DriverManagerDataSource(postgres.getJdbcUrl(), "tienda_owner",
            TestcontainersConfiguration.OWNER_PASSWORD));
    }

    @AfterEach
    void cleanUp() {
        owner.execute("truncate payment_event, payment_checkout, payment");
    }

    @Test
    void givenTheSystem_whenItCreatesAPaymentAndRecordsItsCheckoutAndApproval_thenTheyAreStored() {
        var payment = UUID.randomUUID();
        rls.as(SYSTEM, jdbc -> jdbc.update(INSERT_PAYMENT, payment, UUID.randomUUID(), "PENDING", null, null, null));

        int updated = rls.as(SYSTEM, jdbc -> jdbc.update("""
            update payment set checkout_id = '123-abc', checkout_url = 'https://www.mercadopago.com.ar/checkout/x',
                               status = 'APPROVED', external_payment_id = '987654', updated_at = now()
            where id = ?
            """, payment));

        assertThat(updated).isOne();
        assertThat(rls.as(ADMIN, this::paymentIds)).containsExactly(payment);
    }

    @Test
    void givenAnOrderWithAPayment_whenASecondPaymentOfTheSameProviderIsStored_thenItIsRejected() {
        var order = UUID.randomUUID();
        owner.update(INSERT_PAYMENT, UUID.randomUUID(), order, "PENDING", null, null, null);

        assertThatThrownBy(() -> owner.update(INSERT_PAYMENT, UUID.randomUUID(), order, "PENDING", null, null, null))
            .isInstanceOf(DuplicateKeyException.class).hasMessageContaining("payment_order_provider_uk");
    }

    @Test
    void givenAPaymentOfAnOrderNumber_whenAnotherPaymentOfTheProviderHasTheSameNumber_thenItIsRejected() {
        String insert = """
            insert into payment (id, order_id, order_number, provider, amount_cents, status, created_at, updated_at)
            values (?, ?, ?, 'MERCADOPAGO', 2100000, 'PENDING', now(), now())
            """;
        owner.update(insert, UUID.randomUUID(), UUID.randomUUID(), 1001L);

        assertThatThrownBy(() -> owner.update(insert, UUID.randomUUID(), UUID.randomUUID(), 1001L))
            .isInstanceOf(DuplicateKeyException.class).hasMessageContaining("payment_provider_order_number_uk");
        assertThatThrownBy(() -> owner.update(insert, UUID.randomUUID(), UUID.randomUUID(), 0L))
            .isInstanceOf(DataIntegrityViolationException.class).hasMessageContaining("payment_order_number_ck");
    }

    @Test
    void givenInconsistentPaymentData_whenStored_thenItIsRejected() {
        rejects("PENDING", "123-abc", null, null, "payment_checkout_ck");
        rejects("PENDING", "123-abc", "http://example.com/checkout", null, "payment_checkout_url_ck");
        rejects("APPROVED", null, null, null, "payment_approved_ck");
        rejects("REFUNDED", null, null, "987654", "payment_status_ck");
    }

    @Test
    void givenANotificationRecorded_whenTheSameProviderPaymentAndStatusIsStoredAgain_thenItIsRejected() {
        owner.update(INSERT_EVENT, "111", "APPROVED");

        assertThatThrownBy(() -> owner.update(INSERT_EVENT, "111", "APPROVED"))
            .isInstanceOf(DuplicateKeyException.class).hasMessageContaining("payment_event_pk");
        assertThatThrownBy(() -> owner.update(INSERT_EVENT, "111", "SOMETHING"))
            .isInstanceOf(DataIntegrityViolationException.class).hasMessageContaining("payment_event_status_ck");
        assertThat(owner.update(INSERT_EVENT, "111", "PENDING")).isOne();
    }

    @Test
    void givenAReasonThatIsNotOfTheStoresListOrAnAmountOfZero_whenStored_thenItIsRejected() {
        String insert = """
            insert into payment_event (provider, external_payment_id, status, reason, amount_cents, order_number,
                                       received_at)
            values ('MERCADOPAGO', '111', ?, ?, ?, 1001, now())
            """;

        // The provider's own text never gets in: only the store's codes, and only for a rejection
        assertThatThrownBy(() -> owner.update(insert, "REJECTED", "cc_rejected_high_risk", 100L))
            .isInstanceOf(DataIntegrityViolationException.class).hasMessageContaining("payment_event_reason_ck");
        assertThatThrownBy(() -> owner.update(insert, "APPROVED", "HIGH_RISK", 100L))
            .isInstanceOf(DataIntegrityViolationException.class).hasMessageContaining("payment_event_reason_ck");
        assertThatThrownBy(() -> owner.update(insert, "REJECTED", "HIGH_RISK", 0L))
            .isInstanceOf(DataIntegrityViolationException.class).hasMessageContaining("payment_event_amount_cents_ck");
        assertThat(owner.update(insert, "REJECTED", "HIGH_RISK", 100L)).isOne();
    }

    @Test
    void givenAnAttemptOfAPayment_whenTheSameAttemptOrTheSameCheckoutIsStoredAgain_thenItIsRejected() {
        var payment = UUID.randomUUID();
        owner.update(INSERT_PAYMENT, payment, UUID.randomUUID(), "PENDING", null, null, null);
        owner.update(INSERT_ATTEMPT, payment, "MERCADOPAGO", 1, "pref-1", "https://www.mercadopago.com.ar/x", null);

        assertThatThrownBy(() -> owner.update(INSERT_ATTEMPT, payment, "MERCADOPAGO", 1, null, null, null))
            .isInstanceOf(DuplicateKeyException.class).hasMessageContaining("payment_checkout_pk");
        assertThatThrownBy(() -> owner.update(INSERT_ATTEMPT, payment, "MERCADOPAGO", 2, "pref-1",
                "https://www.mercadopago.com.ar/x", null))
            .isInstanceOf(DuplicateKeyException.class).hasMessageContaining("payment_checkout_provider_checkout_uk");
        assertThat(owner.update(INSERT_ATTEMPT, payment, "MERCADOPAGO", 2, null, null, null)).isOne();
    }

    @Test
    void givenInconsistentAttemptData_whenStored_thenItIsRejected() {
        var payment = UUID.randomUUID();
        owner.update(INSERT_PAYMENT, payment, UUID.randomUUID(), "PENDING", null, null, null);
        Timestamp expiry = Timestamp.from(Instant.parse("2026-10-12T15:10:00Z"));

        rejectsAttempt(payment, "MODO", 1, null, null, null, "payment_checkout_payment_fk");
        rejectsAttempt(UUID.randomUUID(), "MERCADOPAGO", 1, null, null, null, "payment_checkout_payment_fk");
        rejectsAttempt(payment, "MERCADOPAGO", 0, null, null, null, "payment_checkout_attempt_ck");
        rejectsAttempt(payment, "MERCADOPAGO", 1, "pr-1", null, null, "payment_checkout_checkout_ck");
        rejectsAttempt(payment, "MERCADOPAGO", 1, "pr-1", "http://site.modo.com.ar/x", null,
            "payment_checkout_checkout_url_ck");
        rejectsAttempt(payment, "MERCADOPAGO", 1, null, null, expiry, "payment_checkout_expires_ck");
    }

    private void rejectsAttempt(UUID payment, String provider, int attempt, String checkoutId, String checkoutUrl,
                                Timestamp expiresAt, String constraint) {
        assertThatThrownBy(() -> owner.update(INSERT_ATTEMPT, payment, provider, attempt, checkoutId, checkoutUrl,
                expiresAt)).as(constraint)
            .isInstanceOf(DataIntegrityViolationException.class).hasMessageContaining(constraint);
    }

    private void rejects(String status, String checkoutId, String checkoutUrl, String externalId, String constraint) {
        assertThatThrownBy(() -> owner.update(INSERT_PAYMENT, UUID.randomUUID(), UUID.randomUUID(), status,
                checkoutId, checkoutUrl, externalId)).as(constraint)
            .isInstanceOf(DataIntegrityViolationException.class).hasMessageContaining(constraint);
    }

    private List<UUID> paymentIds(JdbcTemplate jdbc) {
        return jdbc.queryForList("select id from payment", UUID.class);
    }
}
