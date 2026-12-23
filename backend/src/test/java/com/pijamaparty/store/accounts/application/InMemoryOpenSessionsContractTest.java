package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.platform.domain.UserId;
import java.util.Set;
import java.util.UUID;

class InMemoryOpenSessionsContractTest extends EndOtherUserSessionsContractTest<InMemoryOpenSessions> {

    @Override
    protected InMemoryOpenSessions createSubject() {
        return new InMemoryOpenSessions();
    }

    @Override
    protected String open(UserId user) {
        String id = UUID.randomUUID().toString();
        subject.open(user, id);
        return id;
    }

    @Override
    protected Set<String> sessionsOf(UserId user) {
        return subject.of(user);
    }
}
