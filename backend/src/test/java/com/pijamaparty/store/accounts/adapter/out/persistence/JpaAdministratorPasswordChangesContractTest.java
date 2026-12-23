package com.pijamaparty.store.accounts.adapter.out.persistence;

import com.pijamaparty.store.TestcontainersConfiguration;
import com.pijamaparty.store.accounts.application.AdministratorPasswordChangesContractTest;
import com.pijamaparty.store.accounts.domain.User;
import com.pijamaparty.store.platform.domain.Actor;
import com.pijamaparty.store.platform.domain.UserId;
import com.pijamaparty.store.platform.persistence.CurrentActor;
import com.pijamaparty.store.platform.testing.ApiTest;
import java.util.Optional;
import java.util.function.Function;
import org.junit.jupiter.api.AfterEach;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;

/** On PostgreSQL, as the administrator itself: the policy and the guard of V47 let these changes through. */
@ApiTest
class JpaAdministratorPasswordChangesContractTest
    extends AdministratorPasswordChangesContractTest<JpaAdministratorPasswordChanges> {

    private final JpaAdministratorPasswordChanges adapter;
    private final JpaUserStore users;
    private final TransactionTemplate transactions;
    private final JdbcTemplate owner;

    JpaAdministratorPasswordChangesContractTest(JpaAdministratorPasswordChanges adapter, JpaUserStore users,
                                                PlatformTransactionManager transactionManager,
                                                PostgreSQLContainer<?> postgres) {
        this.adapter = adapter;
        this.users = users;
        this.transactions = new TransactionTemplate(transactionManager);
        this.owner = new JdbcTemplate(new DriverManagerDataSource(postgres.getJdbcUrl(), "tienda_owner",
            TestcontainersConfiguration.OWNER_PASSWORD));
    }

    @Override
    protected JpaAdministratorPasswordChanges createSubject() {
        return adapter;
    }

    @Override
    protected void arrange(User user) {
        CurrentActor.runAsSystem(() -> transactions.executeWithoutResult(status -> users.save(user)));
    }

    @Override
    protected Optional<User> stored(UserId id) {
        return CurrentActor.callAsSystem(() -> transactions.execute(status -> users.findById(id)));
    }

    @Override
    protected <R> R changingAs(UserId administrator, Function<Optional<User>, R> change) {
        return CurrentActor.callAs(Actor.admin(administrator), () -> subject.changing(administrator, change));
    }

    @AfterEach
    void cleanUp() {
        owner.execute("truncate address, user_token, external_identity, pending_link, admin_recovery_code, app_user");
    }
}
