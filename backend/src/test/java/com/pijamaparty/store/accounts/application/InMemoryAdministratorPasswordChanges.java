package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.accounts.domain.PasswordHash;
import com.pijamaparty.store.accounts.domain.User;
import com.pijamaparty.store.accounts.domain.UserRole;
import com.pijamaparty.store.platform.domain.UserId;
import java.util.Optional;
import java.util.function.Function;

/** Fake of {@link AdministratorPasswordChanges}: like the real one, it keeps the password and nothing else. */
public class InMemoryAdministratorPasswordChanges implements AdministratorPasswordChanges {

    private final InMemoryUserStore users;

    public InMemoryAdministratorPasswordChanges(InMemoryUserStore users) {
        this.users = users;
    }

    @Override
    public synchronized <R> R changing(UserId administrator, Function<Optional<User>, R> change) {
        Optional<User> user = administrator(administrator);
        R result = change.apply(user);
        user.ifPresent(changed -> administrator(administrator).ifPresent(stored -> {
            PasswordHash password = changed.passwordHash().orElseThrow();
            if (!stored.passwordHash().equals(Optional.of(password))) {
                stored.changePassword(password, changed.updatedAt());
                users.save(stored);
            }
        }));
        return result;
    }

    private Optional<User> administrator(UserId id) {
        return users.findById(id).filter(user -> user.role() == UserRole.ADMIN);
    }
}
