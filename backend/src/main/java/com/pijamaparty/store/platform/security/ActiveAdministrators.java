package com.pijamaparty.store.platform.security;

import com.pijamaparty.store.platform.domain.UserId;

/**
 * Whether an administrator may still enter the back office (UC-51). The session keeps the role it had when it signed in,
 * so every request asks this again. The {@code accounts} module implements it.
 */
@FunctionalInterface
public interface ActiveAdministrators {

    boolean isActive(UserId administrator);
}
