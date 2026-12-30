package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.accounts.domain.User;
import com.pijamaparty.store.platform.domain.UserId;
import java.util.Optional;

/** Outbound port: reads a user and locks its row until the caller's transaction ends. */
public interface LockUser {

    Optional<User> lock(UserId id);
}
