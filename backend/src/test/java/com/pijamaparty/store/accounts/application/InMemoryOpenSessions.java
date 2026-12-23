package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.platform.domain.UserId;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;

/** Fake of {@link EndOtherUserSessions}: which sessions are open, and whose they are. */
public class InMemoryOpenSessions implements EndOtherUserSessions {

    private final Map<String, UserId> sessions = new ConcurrentHashMap<>();

    public void open(UserId user, String session) {
        sessions.put(session, user);
    }

    public Set<String> of(UserId user) {
        return sessions.entrySet().stream().filter(session -> session.getValue().equals(user))
            .map(Map.Entry::getKey).collect(Collectors.toSet());
    }

    @Override
    public void endOthers(UserId user, String keptSession) {
        sessions.entrySet().removeIf(session -> session.getValue().equals(user)
            && !session.getKey().equals(keptSession));
    }
}
