package com.pijamaparty.store;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

/**
 * T-E8-56: V51 on a store that already has its administrator, with a second factor and recovery codes, and a customer.
 * Each row is compared whole, before and after.
 */
class AdministratorsMigrationTest {

    private static final String ROWS = "select to_jsonb(u)::text from app_user u order by email";
    private static final String OTHER_TABLES = """
        select to_jsonb(c)::text from admin_recovery_code c
        union all select to_jsonb(t)::text from user_token t
        union all select to_jsonb(e)::text from email_outbox e
        order by 1
        """;

    @Test
    void givenTheCurrentAdministrator_whenV51Runs_thenOnlyTheTwoNewColumnsOfItsRowChange() {
        try (var postgres = new TestcontainersConfiguration().postgresContainer()) {
            var source = new DriverManagerDataSource(postgres.getJdbcUrl(), "tienda_owner",
                TestcontainersConfiguration.OWNER_PASSWORD);
            var owner = new JdbcTemplate(source);
            migrate(source, "50");
            UUID admin = UUID.randomUUID();
            owner.update("""
                insert into app_user (id, email, email_verified, password_hash, name, role, failed_login_attempts,
                                      locked_until, totp_secret, totp_enabled_at, totp_last_step, created_at, updated_at)
                values (?, 'owner@example.com', true, ?, 'Owner', 'ADMIN', 2, now() - interval '1 day',
                        '\\x0102030405', now() - interval '20 days', 59000000, now() - interval '30 days',
                        now() - interval '2 days')
                """, admin, "{bcrypt}$2a$12$" + "a".repeat(53));
            owner.update("""
                insert into app_user (id, email, email_verified, password_hash, name, role, phone,
                                      failed_login_attempts, created_at, updated_at)
                values (?, 'ana@example.com', true, null, 'Ana', 'CUSTOMER', '3425551234', 0, now(), now())
                """, UUID.randomUUID());
            owner.update("""
                insert into admin_recovery_code (user_id, code_hash, created_at) values (?, sha256('a'), now())
                """, admin);
            owner.update("""
                insert into user_token (id, user_id, purpose, token_hash, created_at, expires_at)
                select gen_random_uuid(), id, 'PASSWORD_RESET', repeat('a', 64), now(), now() + interval '30 minutes'
                from app_user where role = 'CUSTOMER'
                """);
            owner.update("""
                insert into email_outbox (id, type, reference, status, attempts, next_attempt_at, created_at, updated_at)
                values (gen_random_uuid(), 'ORDER_PAID_ADMIN', gen_random_uuid(), 'PENDING', 0, now(), now(), now())
                """);
            List<String> before = owner.queryForList(ROWS, String.class);
            List<String> othersBefore = owner.queryForList(OTHER_TABLES, String.class);

            migrate(source, "51");

            assertThat(owner.queryForList("""
                select (to_jsonb(u) - 'admin_state' - 'admin_slot')::text from app_user u order by email
                """, String.class)).isEqualTo(before);
            assertThat(owner.queryForList(OTHER_TABLES, String.class)).isEqualTo(othersBefore);
            assertThat(owner.queryForMap("select id, admin_state, admin_slot from app_user where role = 'ADMIN'"))
                .containsEntry("id", admin).containsEntry("admin_state", "ACTIVE").containsEntry("admin_slot", 1);
            assertThat(owner.queryForMap("select admin_state, admin_slot from app_user where role = 'CUSTOMER'"))
                .containsEntry("admin_state", null).containsEntry("admin_slot", null);
        }
    }

    private static void migrate(DriverManagerDataSource source, String target) {
        Flyway.configure().dataSource(source).locations("classpath:db/migration").target(target).load().migrate();
    }
}
