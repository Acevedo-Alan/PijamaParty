package com.pijamaparty.store.accounts.adapter.out.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import com.pijamaparty.store.TestcontainersConfiguration;
import com.pijamaparty.store.accounts.application.AdministratorTeamsContractTest;
import com.pijamaparty.store.accounts.domain.PasswordHash;
import com.pijamaparty.store.accounts.domain.User;
import com.pijamaparty.store.accounts.domain.UserToken;
import com.pijamaparty.store.platform.domain.Actor;
import com.pijamaparty.store.platform.domain.UserId;
import com.pijamaparty.store.platform.persistence.CurrentActor;
import com.pijamaparty.store.platform.testing.ApiTest;
import java.sql.Timestamp;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;

/** On PostgreSQL, as the administrator that acts: the policies and the guard of V51 let these changes through. */
@ApiTest
class JdbcAdministratorTeamsContractTest extends AdministratorTeamsContractTest<JdbcAdministratorTeams> {

    private final JdbcAdministratorTeams adapter;
    private final JdbcActiveAdministrators active;
    private final JpaUserStore users;
    private final TransactionTemplate transactions;
    private final JdbcTemplate owner;

    JdbcAdministratorTeamsContractTest(JdbcAdministratorTeams adapter, JdbcActiveAdministrators active,
                                       JpaUserStore users, PlatformTransactionManager transactionManager,
                                       PostgreSQLContainer<?> postgres) {
        this.adapter = adapter;
        this.active = active;
        this.users = users;
        this.transactions = new TransactionTemplate(transactionManager);
        this.owner = new JdbcTemplate(new DriverManagerDataSource(postgres.getJdbcUrl(), "tienda_owner",
            TestcontainersConfiguration.OWNER_PASSWORD));
    }

    @Override
    protected JdbcAdministratorTeams createSubject() {
        return adapter;
    }

    @Override
    protected void arrangeInitial(User administrator) {
        CurrentActor.runAsSystem(() -> transactions.executeWithoutResult(status -> users.save(administrator)));
    }

    @Override
    protected void arrangeCustomer(User customer) {
        CurrentActor.runAsSystem(() -> transactions.executeWithoutResult(status -> users.save(customer)));
    }

    @Override
    protected Optional<User> stored(UserId id) {
        return CurrentActor.callAsSystem(() -> transactions.execute(status -> users.findById(id)));
    }

    @Override
    protected <R> R as(UserId administrator, Supplier<R> action) {
        return CurrentActor.callAs(Actor.admin(administrator), action);
    }

    @Override
    protected void arrangeLink(UserToken token) {
        owner.update("""
            insert into user_token (id, user_id, purpose, token_hash, created_at, expires_at)
            values (?, ?, 'ADMIN_INVITATION', ?, ?, ?)
            """, token.id(), token.userId().value(), token.tokenHash(), Timestamp.from(token.createdAt()),
            Timestamp.from(token.expiresAt()));
    }

    @Override
    protected long links() {
        return owner.queryForObject("select count(*) from user_token", Long.class);
    }

    @Override
    protected void activate(UserId administrator) {
        owner.update("update app_user set admin_state = 'ACTIVE', email_verified = true, password_hash = ? where id = ?",
            new PasswordHash("{bcrypt}$2a$12$" + "c".repeat(53)).value(), administrator.value());
    }

    @AfterEach
    void cleanUp() {
        owner.execute("truncate address, user_token, external_identity, pending_link, admin_recovery_code, app_user");
    }

    @Test
    void givenEachState_whenAskingWhetherItIsActive_thenOnlyAnActiveAdministratorIs() {
        UUID id = owner.queryForObject("select id from app_user", UUID.class);

        assertThat(active.isActive(UserId.of(id))).isTrue();
        assertThat(active.isActive(UserId.of(UUID.randomUUID()))).isFalse();
        owner.update("""
            update app_user set admin_state = 'DISABLED', admin_slot = null, totp_secret = null, totp_enabled_at = null,
                                totp_last_step = null
            """);
        assertThat(active.isActive(UserId.of(id))).isFalse();
    }
}
