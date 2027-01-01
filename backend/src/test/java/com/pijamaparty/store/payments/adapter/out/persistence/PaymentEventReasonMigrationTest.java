package com.pijamaparty.store.payments.adapter.out.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.TestcontainersConfiguration;
import com.pijamaparty.store.platform.testing.ApiTest;
import java.sql.Statement;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;

/**
 * T-E3-40: V52 over a database that already has payments and notifications, migrated up to V51 first. They keep every
 * value, nobody reads or writes more than before, the version before still records its notifications, and the reversal
 * of the runbook leaves the table as it was.
 */
@ApiTest
class PaymentEventReasonMigrationTest {

    private static final String DATABASE = "payment_event_reason_migration";
    private static final String CREATE = "create database payment_event_reason_migration owner tienda_owner";
    private static final String DROP = "drop database if exists payment_event_reason_migration with (force)";
    private static final String EVENTS =
        "select to_jsonb(e)::text from payment_event e order by external_payment_id, status";
    private static final String EVENTS_WITHOUT_THE_NEW_COLUMNS = """
        select (to_jsonb(e) - 'reason' - 'amount_cents')::text from payment_event e order by external_payment_id, status
        """;
    private static final String PAYMENTS = "select to_jsonb(p)::text from payment p order by order_number";
    private static final String POLICIES = """
        select policyname, cmd, roles::text, qual, with_check from pg_policies where tablename = 'payment_event'
        order by policyname
        """;
    private static final String GRANTS = """
        select grantee, privilege_type from information_schema.role_table_grants where table_name = 'payment_event'
        order by grantee, privilege_type
        """;
    private static final String FLAGS =
        "select relrowsecurity, relforcerowsecurity from pg_class where oid = 'payment_event'::regclass";
    private static final String CONSTRAINTS = """
        select conname, pg_get_constraintdef(oid) as definition from pg_constraint
        where conrelid = 'payment_event'::regclass order by conname
        """;

    // As the version before V52 writes it.
    private static final String RECORD = """
        insert into payment_event (provider, external_payment_id, status, order_number, received_at)
        values ('MERCADOPAGO', ?, ?, 1001, '2026-12-30T21:07:00Z')
        on conflict (provider, external_payment_id, status) do nothing
        """;

    // docs/operations/RUNBOOK.md, section 7.
    private static final List<String> REVERSAL = List.of(
        "drop index payment_event_order_number_idx",
        """
        insert into payment_event (provider, external_payment_id, status, order_number, received_at)
        select provider, external_payment_id, 'OTHER', order_number, min(received_at) from payment_event
        where status in ('PARTIALLY_REFUNDED', 'REFUNDED', 'CHARGED_BACK')
        group by provider, external_payment_id, order_number
        on conflict (provider, external_payment_id, status) do nothing
        """,
        "delete from payment_event where status in ('PARTIALLY_REFUNDED', 'REFUNDED', 'CHARGED_BACK')",
        """
        alter table payment_event
            drop constraint payment_event_reason_ck,
            drop constraint payment_event_amount_cents_ck,
            drop constraint payment_event_status_ck,
            add constraint payment_event_status_ck check (status in ('APPROVED', 'REJECTED', 'PENDING', 'OTHER')),
            drop column reason,
            drop column amount_cents
        """,
        "delete from flyway_schema_history where version = '52'");

    private final PostgreSQLContainer<?> postgres;
    private final JdbcTemplate superuser;

    PaymentEventReasonMigrationTest(PostgreSQLContainer<?> postgres) {
        this.postgres = postgres;
        this.superuser = new JdbcTemplate(new DriverManagerDataSource(postgres.getJdbcUrl(), postgres.getUsername(),
            postgres.getPassword()));
    }

    @BeforeEach
    void createDatabase() {
        dropDatabase();
        superuser.execute(CREATE);
        new JdbcTemplate(new DriverManagerDataSource(urlOf(), postgres.getUsername(), postgres.getPassword()))
            .execute("alter schema public owner to tienda_owner");
    }

    // Without the container's 10-second statement timeout: forcing the drop waits for the other sessions to end.
    @AfterEach
    void dropDatabase() {
        superuser.execute((ConnectionCallback<Void>) connection -> {
            try (Statement statement = connection.createStatement()) {
                statement.execute("set statement_timeout = 0");
                statement.execute(DROP);
            }
            return null;
        });
    }

    @Test
    void givenPaymentsBeforeV52_whenMigratedAndReversed_thenTheyAndTheirProtectionStayTheSame() {
        migrateTo("51");
        var owner = new JdbcTemplate(new DriverManagerDataSource(urlOf(), "tienda_owner",
            TestcontainersConfiguration.OWNER_PASSWORD));
        owner.update("""
            insert into payment (id, order_id, order_number, provider, amount_cents, status, external_payment_id,
                                 created_at, updated_at)
            values (?, ?, 1001, 'MERCADOPAGO', 2100000, 'APPROVED', 'ORD2', '2026-12-30T21:00:00Z', '2026-12-30T21:12:00Z')
            """, UUID.randomUUID(), UUID.randomUUID());
        owner.update(RECORD, "ORD1", "REJECTED");
        owner.update(RECORD, "ORD2", "APPROVED");
        owner.update(RECORD, "ORD2", "OTHER");
        List<String> events = owner.queryForList(EVENTS, String.class);
        List<String> payments = owner.queryForList(PAYMENTS, String.class);
        List<Map<String, Object>> protection = protectionOf(owner);
        List<Map<String, Object>> constraints = owner.queryForList(CONSTRAINTS);

        migrateTo("52");

        List<String> after = owner.queryForList(EVENTS, String.class);
        assertThat(owner.queryForList(EVENTS_WITHOUT_THE_NEW_COLUMNS, String.class)).isEqualTo(events);
        assertThat(after).allSatisfy(row -> assertThat(row).contains("\"reason\": null", "\"amount_cents\": null"));
        assertThat(owner.queryForList(PAYMENTS, String.class)).isEqualTo(payments);
        assertThat(protectionOf(owner)).isEqualTo(protection);

        // The version before, back on with V52 in place, still records
        assertThat(owner.update(RECORD, "ORD3", "REJECTED")).isOne();
        owner.update("delete from payment_event where external_payment_id = 'ORD3'");
        owner.update(RECORD, "ORD2", "CHARGED_BACK");

        REVERSAL.forEach(owner::execute);

        assertThat(owner.queryForList(EVENTS, String.class)).isEqualTo(events);
        assertThat(owner.queryForList(PAYMENTS, String.class)).isEqualTo(payments);
        assertThat(protectionOf(owner)).isEqualTo(protection);
        assertThat(owner.queryForList(CONSTRAINTS)).isEqualTo(constraints);

        // And the next deploy can apply it again
        migrateTo("52");
        assertThat(owner.queryForList(EVENTS_WITHOUT_THE_NEW_COLUMNS, String.class)).isEqualTo(events);
    }

    private static List<Map<String, Object>> protectionOf(JdbcTemplate owner) {
        var protection = new java.util.ArrayList<>(owner.queryForList(POLICIES));
        protection.addAll(owner.queryForList(GRANTS));
        protection.addAll(owner.queryForList(FLAGS));
        return protection;
    }

    private void migrateTo(String version) {
        Flyway.configure()
            .dataSource(urlOf(), "tienda_owner", TestcontainersConfiguration.OWNER_PASSWORD)
            .locations("classpath:db/migration")
            .target(version)
            .load()
            .migrate();
    }

    private String urlOf() {
        return postgres.getJdbcUrl().replaceFirst("/[^/?]+(\\?|$)", "/" + DATABASE + "$1");
    }
}
