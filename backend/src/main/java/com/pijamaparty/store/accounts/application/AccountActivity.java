package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.activity.api.ActivityEntry;

/**
 * Outbound port: records the administrator's sign-ins and changes of password in the activity log (UC-37), in the
 * caller's transaction. A use case that changed nothing records nothing.
 */
@FunctionalInterface
public interface AccountActivity {

    void record(ActivityEntry entry);
}
