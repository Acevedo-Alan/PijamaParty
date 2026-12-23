package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.platform.domain.UserId;

/** Outbound port: signs a user out everywhere but in one session, the one that asks (UC-04, T-E1-25). */
public interface EndOtherUserSessions {

    void endOthers(UserId user, String keptSession);
}
