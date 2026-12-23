package com.pijamaparty.store.accounts.adapter.out.persistence;

import com.pijamaparty.store.accounts.application.AdministratorPasswordChanges;
import com.pijamaparty.store.accounts.domain.User;
import com.pijamaparty.store.platform.domain.UserId;
import java.util.Optional;
import java.util.function.Function;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * UC-04 (T-E1-25): its own transaction as the current actor, which the transaction manager passes to Row Level Security
 * (RNF-27). The policy and the guard of V47 let the administrator update its own password only.
 */
@Repository
class JpaAdministratorPasswordChanges implements AdministratorPasswordChanges {

    private final UserJpaRepository users;
    private final TransactionTemplate transactions;

    JpaAdministratorPasswordChanges(UserJpaRepository users, PlatformTransactionManager transactionManager) {
        this.users = users;
        this.transactions = new TransactionTemplate(transactionManager);
    }

    @Override
    public <R> R changing(UserId administrator, Function<Optional<User>, R> change) {
        return transactions.execute(status -> {
            Optional<UserEntity> row = users.findLockedById(administrator.value());
            Optional<User> user = row.map(UserEntity::toDomain);
            R result = change.apply(user);
            // The entity is managed: the changed password is flushed at commit.
            row.ifPresent(entity -> entity.copyPasswordFrom(user.orElseThrow()));
            return result;
        });
    }
}
