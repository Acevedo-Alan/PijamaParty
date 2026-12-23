package com.pijamaparty.store.accounts.adapter.out.session;

import com.pijamaparty.store.accounts.application.EndOtherUserSessionsContractTest;
import com.pijamaparty.store.platform.domain.UserId;
import com.pijamaparty.store.platform.testing.ApiTest;
import java.util.Set;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.session.Session;

/** On the sessions Spring Session stores in PostgreSQL, found by the principal name the sign-in writes. */
@ApiTest
class SpringUserSessionsContractTest extends EndOtherUserSessionsContractTest<SpringUserSessions> {

    private final SpringUserSessions adapter;
    private final FindByIndexNameSessionRepository<? extends Session> sessions;

    SpringUserSessionsContractTest(SpringUserSessions adapter,
                                   FindByIndexNameSessionRepository<? extends Session> sessions) {
        this.adapter = adapter;
        this.sessions = sessions;
    }

    @Override
    protected SpringUserSessions createSubject() {
        return adapter;
    }

    @Override
    protected String open(UserId user) {
        return open(sessions, user);
    }

    private static <S extends Session> String open(FindByIndexNameSessionRepository<S> sessions, UserId user) {
        S session = sessions.createSession();
        session.setAttribute(FindByIndexNameSessionRepository.PRINCIPAL_NAME_INDEX_NAME, user.toString());
        sessions.save(session);
        return session.getId();
    }

    @Override
    protected Set<String> sessionsOf(UserId user) {
        return Set.copyOf(sessions.findByPrincipalName(user.toString()).keySet());
    }
}
