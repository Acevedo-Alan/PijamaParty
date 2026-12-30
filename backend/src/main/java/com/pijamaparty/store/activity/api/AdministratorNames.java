package com.pijamaparty.store.activity.api;

import com.pijamaparty.store.platform.domain.UserId;
import java.util.Collection;
import java.util.Map;

/**
 * UC-37 (T-E8-57): the names of the administrators in the entries, which store ids only. The {@code accounts} module
 * implements it, because it already depends on this one (ARCHITECTURE.md section 3, rule 3).
 */
public interface AdministratorNames {

    /** @return the names found, by user id, in the caller's transaction; an account that no longer exists has none */
    Map<UserId, String> namesOf(Collection<UserId> ids);
}
