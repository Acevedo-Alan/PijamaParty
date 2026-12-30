package com.pijamaparty.store.accounts.adapter.out.persistence;

import static com.pijamaparty.store.platform.testing.RlsPolicyTester.ADMIN;
import static com.pijamaparty.store.platform.testing.RlsPolicyTester.ADMIN_ID;
import static com.pijamaparty.store.platform.testing.RlsPolicyTester.CUSTOMER_A;
import static com.pijamaparty.store.platform.testing.RlsPolicyTester.CUSTOMER_A_ID;
import static com.pijamaparty.store.platform.testing.RlsPolicyTester.GUEST;
import static com.pijamaparty.store.platform.testing.RlsPolicyTester.SYSTEM;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pijamaparty.store.TestcontainersConfiguration;
import com.pijamaparty.store.platform.domain.Actor;
import com.pijamaparty.store.platform.domain.UserId;
import com.pijamaparty.store.platform.testing.ApiTest;
import com.pijamaparty.store.platform.testing.RlsPolicyTester;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CyclicBarrier;
import java.util.function.Function;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.PlatformTransactionManager;
import org.testcontainers.containers.PostgreSQLContainer;

/** UC-51 (V51): what each actor may do to the row of an administrator, in the database, whatever the code above does. */
@ApiTest
class AdministratorsRowLevelSecurityTest {

    private static final UserId SECOND_ID = UserId.of(new UUID(0xAD, 2));
    private static final Actor SECOND = Actor.admin(SECOND_ID);
    private static final String HASH = "{bcrypt}$2a$12$" + "a".repeat(53);
    private static final String OTHER_HASH = "{bcrypt}$2a$12$" + "b".repeat(53);
    private static final String INSERT = """
        insert into app_user (id, email, email_verified, password_hash, name, role, admin_state, admin_slot,
                              failed_login_attempts, created_at, updated_at)
        values (?, ?, ?, ?, 'Test', ?, ?, ?, 0, now(), now())
        """;
    private static final String DISABLE = """
        update app_user set admin_state = 'DISABLED', admin_slot = null, password_hash = ?, totp_secret = null,
                            totp_enabled_at = null, totp_last_step = null, failed_login_attempts = 0,
                            locked_until = null
        where id = ?
        """;

    private static final String REVOKE = "select app_revoke_admin_invitation_links(?)::text as revoked";

    private final RlsPolicyTester rls;
    private final JdbcTemplate owner;

    AdministratorsRowLevelSecurityTest(PlatformTransactionManager transactionManager, JdbcTemplate jdbc,
                                       PostgreSQLContainer<?> postgres) {
        this.rls = new RlsPolicyTester(transactionManager, jdbc);
        this.owner = new JdbcTemplate(new DriverManagerDataSource(postgres.getJdbcUrl(), "tienda_owner",
            TestcontainersConfiguration.OWNER_PASSWORD));
    }

    @BeforeEach
    void twoAdministratorsAndACustomer() {
        owner.update(INSERT, CUSTOMER_A_ID.value(), "a@example.com", true, HASH, "CUSTOMER", null, null);
        owner.update(INSERT, ADMIN_ID.value(), "owner@example.com", true, HASH, "ADMIN", "ACTIVE", 1);
        owner.update(INSERT, SECOND_ID.value(), "second@example.com", true, HASH, "ADMIN", "ACTIVE", 2);
        owner.update("""
            update app_user set totp_secret = '\\x01', totp_enabled_at = now(), totp_last_step = 1 where role = 'ADMIN'
            """);
        owner.update("insert into admin_recovery_code (user_id, code_hash, created_at) values (?, sha256('a'), now())",
            SECOND_ID.value());
    }

    @AfterEach
    void cleanUp() {
        owner.execute("truncate email_outbox, address, user_token, external_identity, pending_link, "
            + "admin_recovery_code, app_user");
    }

    @Test
    void givenACustomerOrAGuest_whenReachingForAdministrators_thenItReadsAndChangesNothing() {
        for (Actor actor : List.of(CUSTOMER_A, GUEST)) {
            assertThat(rls.<List<UUID>>as(actor, sql -> sql.queryForList(
                "select id from app_user where role = 'ADMIN'", UUID.class))).isEmpty();
            assertThat(rls.<Integer>as(actor, sql -> sql.update(
                "update app_user set name = 'Changed' where role = 'ADMIN'"))).isZero();
            assertThat(rls.<Integer>as(actor, sql -> sql.update("delete from app_user where role = 'ADMIN'"))).isZero();
            refused(actor, sql -> invite(sql, 3), "row-level security");
        }
        refused(CUSTOMER_A, sql -> sql.update(
            "update app_user set role = 'ADMIN', admin_state = 'ACTIVE', admin_slot = 3 where id = ?",
            CUSTOMER_A_ID.value()), "a customer may only update");
    }

    @Test
    void givenAnAdministrator_whenReading_thenItSeesTheOthers() {
        assertThat(rls.<List<UUID>>as(ADMIN, sql -> sql.queryForList(
            "select id from app_user where role = 'ADMIN' order by id", UUID.class)))
            .containsExactly(ADMIN_ID.value(), SECOND_ID.value());
    }

    @Test
    void givenAnotherAdministrator_whenEditingAnythingOfIt_thenItIsRejected() {
        for (String change : List.of("name = 'Other'", "email = 'evil@example.com'", "email_verified = false",
                "phone = '3425551234'", "password_hash = '" + OTHER_HASH + "'", "failed_login_attempts = 3",
                "locked_until = now()", "created_at = now()", "role = 'CUSTOMER', admin_state = null, admin_slot = null",
                "totp_secret = null, totp_enabled_at = null, totp_last_step = null", "totp_secret = '\\x02'",
                "admin_slot = 3", "admin_state = 'INVITED'",
                // disabling that leaves something behind, or changes something else
                "admin_state = 'DISABLED', admin_slot = null, totp_secret = null, totp_enabled_at = null, "
                    + "totp_last_step = null",
                "admin_state = 'DISABLED', admin_slot = null, password_hash = '" + OTHER_HASH + "', "
                    + "totp_secret = null, totp_enabled_at = null, totp_last_step = null, name = 'Other'")) {
            assertThatThrownBy(() -> rls.as(ADMIN, sql -> sql.update(
                    "update app_user set " + change + " where id = ?", SECOND_ID.value())))
                .as(change).isInstanceOf(DataAccessException.class);
        }
        assertThat(owner.queryForObject("select count(*) from app_user where id = ? and name = 'Test'"
            + " and admin_state = 'ACTIVE' and password_hash = ?", Integer.class, SECOND_ID.value(), HASH)).isOne();
    }

    @Test
    void givenAnotherAdministrator_whenDisablingAndInvitingItBack_thenItIsAllowedAndItsCodesAndLinksGo() {
        assertThat(rls.<Integer>as(ADMIN, sql -> sql.update(DISABLE, OTHER_HASH, SECOND_ID.value()))).isOne();
        assertThat(owner.queryForObject("select count(*) from admin_recovery_code", Integer.class)).isZero();

        assertThat(rls.<Integer>as(ADMIN, this::inviteSecondAgain)).isOne();
        token(SECOND_ID);
        assertThat(rls.<Integer>as(ADMIN, this::inviteSecondAgain)).as("resent").isOne();
        rls.<Object>as(ADMIN, sql -> sql.queryForMap(REVOKE, SECOND_ID.value()));
        assertThat(owner.queryForObject("select count(*) from user_token", Integer.class)).isZero();

        for (String change : List.of("password_hash = '" + HASH + "'", "admin_state = 'ACTIVE'",
                "email = 'evil@example.com'", "admin_slot = 3")) {
            refused(ADMIN, sql -> sql.update("update app_user set " + change + " where id = ?", SECOND_ID.value()),
                "an administrator may only invite or disable another");
        }
        assertThat(rls.<Integer>as(ADMIN, sql -> sql.update("delete from app_user where id = ?", SECOND_ID.value())))
            .as("it entered before: its row stays").isZero();
    }

    @Test
    void givenAnInvitedOneWithItsLink_whenItsFailedSignInsAreCountedOrItIsLocked_thenTheLinkStays() {
        rls.<Integer>as(ADMIN, sql -> invite(sql, 3));
        UUID invited = owner.queryForObject("select id from app_user where admin_state = 'INVITED'", UUID.class);
        token(UserId.of(invited));

        rls.<Integer>as(SYSTEM, sql -> sql.update(
            "update app_user set failed_login_attempts = 4 where id = ?", invited));
        rls.<Integer>as(SYSTEM, sql -> sql.update("""
            update app_user set failed_login_attempts = 0, locked_until = now() + interval '15 minutes' where id = ?
            """, invited));

        assertThat(owner.queryForObject("select count(*) from user_token where user_id = ?", Integer.class, invited))
            .isOne();
    }

    @Test
    void givenAnInvitedOneWithItsLink_whenAnybodyButAnActiveAdministratorRevokesIt_thenItIsRejected() {
        rls.<Integer>as(ADMIN, sql -> invite(sql, 3));
        UUID invited = owner.queryForObject("select id from app_user where admin_state = 'INVITED'", UUID.class);
        token(UserId.of(invited));
        rls.<Integer>as(ADMIN, sql -> sql.update(DISABLE, OTHER_HASH, SECOND_ID.value()));

        for (Actor actor : List.of(CUSTOMER_A, GUEST, SYSTEM, SECOND)) {
            refused(actor, sql -> sql.queryForMap(REVOKE, invited).size(), "only an active administrator revokes");
        }
        refused(ADMIN, sql -> sql.queryForMap(REVOKE, SECOND_ID.value()).size(), "only an active administrator revokes");
        assertThat(owner.queryForObject("select count(*) from user_token", Integer.class)).isOne();
    }

    /** Place 1 is free, but there are administrators: neither a public nor a background path creates another. */
    @Test
    void givenTheOneInPlaceOneDisabled_whenTheSystemCreatesAnAdministrator_thenItIsRejected() {
        rls.<Integer>as(SECOND, sql -> sql.update(DISABLE, OTHER_HASH, ADMIN_ID.value()));

        refused(SYSTEM, sql -> sql.update(INSERT, UUID.randomUUID(), "x@example.com", true, HASH, "ADMIN", "ACTIVE", 1),
            "row-level security");

        owner.update("update app_user set admin_state = 'DISABLED', admin_slot = null, totp_secret = null, "
            + "totp_enabled_at = null, totp_last_step = null where id = ?", SECOND_ID.value());
        refused(SYSTEM, sql -> sql.update(INSERT, UUID.randomUUID(), "x@example.com", true, HASH, "ADMIN", "ACTIVE", 1),
            "row-level security");
    }

    @Test
    void givenADisabledAdministrator_whenItsOldSessionStillActs_thenItManagesNobody() {
        rls.as(ADMIN, sql -> sql.update(DISABLE, OTHER_HASH, SECOND_ID.value()));

        refused(SECOND, sql -> sql.update(DISABLE, OTHER_HASH, ADMIN_ID.value()), "only an active administrator");
        refused(SECOND, sql -> invite(sql, 3), "row-level security");
    }

    @Test
    void givenAnyAdministrator_whenChangingItsOwnState_thenItIsRejected() {
        refused(ADMIN, sql -> sql.update(DISABLE, OTHER_HASH, ADMIN_ID.value()),
            "the administrator may only update its password");
        refused(ADMIN, sql -> sql.update("update app_user set admin_slot = 3 where id = ?", ADMIN_ID.value()),
            "the administrator may only update its password");
        assertThat(rls.<Integer>as(ADMIN, sql -> sql.update("delete from app_user where role = 'ADMIN'"))).isZero();
    }

    @Test
    void givenTwoAdministrators_whenEachDisablesTheOtherAtOnce_thenOneStaysActive() throws Exception {
        var both = new CyclicBarrier(2);
        var results = List.of(disabling(ADMIN, SECOND_ID, both), disabling(SECOND, ADMIN_ID, both));
        for (var result : results) {
            result.handle((changed, failure) -> null).get();
        }

        assertThat(owner.queryForObject("select count(*) from app_user where admin_state = 'ACTIVE'", Integer.class))
            .isOne();
    }

    @Test
    void givenAnActiveAdministrator_whenInviting_thenOnlyAnInvitedOneAndOnlyInAFreePlace() {
        assertThat(rls.<Integer>as(ADMIN, sql -> invite(sql, 3))).isOne();
        assertThatThrownBy(() -> rls.<Integer>as(ADMIN, sql -> invite(sql, 3)))
            .isInstanceOf(DuplicateKeyException.class);
        assertThatThrownBy(() -> rls.<Integer>as(ADMIN, sql -> invite(sql, 4)))
            .isInstanceOf(DataIntegrityViolationException.class).hasMessageContaining("app_user_admin_slot_ck");
        owner.update("delete from app_user where admin_state = 'INVITED'");
        refused(ADMIN, sql -> sql.update(INSERT, UUID.randomUUID(), "x@example.com", true, HASH, "ADMIN", "ACTIVE", 3),
            "row-level security");
        refused(ADMIN, sql -> sql.update(INSERT, UUID.randomUUID(), "x@example.com", false, HASH, "CUSTOMER", null,
            null), "row-level security");
    }

    @Test
    void givenSomebodyThatNeverEntered_whenItsInvitationIsCancelled_thenTheAccountIsDeleted() {
        rls.<Integer>as(ADMIN, sql -> invite(sql, 3));

        assertThat(rls.<Integer>as(ADMIN, sql -> sql.update("delete from app_user"))).isOne();
        assertThat(owner.queryForObject("select count(*) from app_user", Integer.class)).isEqualTo(3);
    }

    @Test
    void givenTheSystem_whenActivatingWithoutTheToken_thenItIsRejected() {
        rls.<Integer>as(ADMIN, sql -> invite(sql, 3));
        refused(SYSTEM, sql -> sql.update("""
            update app_user set admin_state = 'ACTIVE', email_verified = true, password_hash = ?
            where admin_state = 'INVITED'
            """, OTHER_HASH), "the system may only update");
        refused(SYSTEM, sql -> sql.update("update app_user set admin_state = 'DISABLED', admin_slot = null where id = ?",
            SECOND_ID.value()), "the system may only update");
        refused(SYSTEM, sql -> sql.update(INSERT, UUID.randomUUID(), "x@example.com", true, HASH, "ADMIN", "INVITED", 3),
            "row-level security");
    }

    @Test
    void givenAnAdministrator_whenTouchingTheOutboxOrTheTokens_thenItOnlyEnqueuesAnInvitation() {
        String enqueue = """
            insert into email_outbox (id, type, reference, version, status, attempts, next_attempt_at, created_at,
                                      updated_at)
            values (gen_random_uuid(), ?, ?, 1, 'PENDING', 0, now(), now(), now())
            """;
        rls.<Integer>as(ADMIN, sql -> invite(sql, 3));
        UUID invited = owner.queryForObject("select id from app_user where admin_state = 'INVITED'", UUID.class);

        assertThat(rls.<Integer>as(ADMIN, sql -> sql.update(enqueue, "ADMIN_INVITATION", invited))).isOne();
        refused(ADMIN, sql -> sql.update(enqueue, "ADMIN_INVITATION", SECOND_ID.value()), "row-level security");
        refused(ADMIN, sql -> sql.update(enqueue, "PASSWORD_RESET", CUSTOMER_A_ID.value()), "row-level security");
        refused(ADMIN, sql -> sql.update("update email_outbox set attempts = 1"), "row-level security");
        token(UserId.of(invited));
        assertThat(rls.<List<String>>as(ADMIN, sql -> sql.queryForList("select token_hash from user_token",
            String.class))).isEmpty();
        assertThat(rls.<List<UUID>>as(ADMIN, sql -> sql.queryForList("select user_id from admin_recovery_code",
            UUID.class))).isEmpty();
    }

    private CompletableFuture<Integer> disabling(Actor actor, UserId other, CyclicBarrier both) {
        return CompletableFuture.supplyAsync(() -> rls.as(actor, sql -> {
            sql.queryForList("select 1");
            try {
                both.await();
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
            return sql.update(DISABLE, OTHER_HASH, other.value());
        }));
    }

    private int inviteSecondAgain(JdbcTemplate sql) {
        return sql.update("""
            update app_user set admin_state = 'INVITED', admin_slot = 2, updated_at = now() where id = ?
            """, SECOND_ID.value());
    }

    private static int invite(JdbcTemplate sql, int slot) {
        UUID id = UUID.randomUUID();
        return sql.update(INSERT, id, id + "@example.com", false, HASH, "ADMIN", "INVITED", slot);
    }

    private void token(UserId user) {
        owner.update("""
            insert into user_token (id, user_id, purpose, token_hash, created_at, expires_at)
            values (gen_random_uuid(), ?, 'ADMIN_INVITATION', repeat('a', 64), now(), now() + interval '24 hours')
            """, user.value());
    }

    private void refused(Actor actor, Function<JdbcTemplate, Integer> change, String reason) {
        assertThatThrownBy(() -> rls.as(actor, change)).as(reason).isInstanceOf(DataAccessException.class)
            .hasStackTraceContaining(reason);
    }
}
