package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.accounts.domain.User;
import com.pijamaparty.store.platform.domain.UserId;
import java.util.Optional;
import java.util.function.Function;

/**
 * Outbound port for the administrator's change of its own password (UC-04, T-E1-25). The implementation runs the block
 * in its own short transaction as the current actor, so slow hashes stay outside it (RNF-21) and the database lets the
 * administrator change nothing but its password (V47).
 */
public interface AdministratorPasswordChanges {

    /**
     * Loads the administrator with a row lock, hands it to {@code change} and saves its password. Empty when the
     * current actor cannot see a user with that id.
     */
    <R> R changing(UserId administrator, Function<Optional<User>, R> change);
}
