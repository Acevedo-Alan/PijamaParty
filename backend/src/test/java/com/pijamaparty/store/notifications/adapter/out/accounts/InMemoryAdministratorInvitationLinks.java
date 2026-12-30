package com.pijamaparty.store.notifications.adapter.out.accounts;

import com.pijamaparty.store.accounts.api.AdministratorInvitationLinks;
import com.pijamaparty.store.platform.application.InMemoryTokenGenerator;
import com.pijamaparty.store.platform.domain.AccessToken.AccountToken;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

/** Fake of {@code accounts.api.AdministratorInvitationLinks}: invited administrators, each issue a new token. */
class InMemoryAdministratorInvitationLinks implements AdministratorInvitationLinks {

    private final Map<UUID, String[]> invited = new ConcurrentHashMap<>();
    private final AtomicLong issued = new AtomicLong();

    UUID invite(String email, String name) {
        UUID id = UUID.randomUUID();
        invited.put(id, new String[] {email, name});
        return id;
    }

    @Override
    public Optional<AdministratorInvitationLink> issue(UUID userId) {
        return Optional.ofNullable(invited.get(userId)).map(customer -> new AdministratorInvitationLink(customer[0],
            customer[1], new AccountToken(InMemoryTokenGenerator.nth(issued.incrementAndGet()))));
    }
}
