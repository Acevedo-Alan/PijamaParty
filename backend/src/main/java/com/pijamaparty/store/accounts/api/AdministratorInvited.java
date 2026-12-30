package com.pijamaparty.store.accounts.api;

import com.pijamaparty.store.platform.domain.DomainEvent;
import java.util.Objects;
import java.util.UUID;

/**
 * UC-51 (T-E8-56): an administrator was invited, or its invitation sent again. Published in that transaction, as the
 * administrator that did it; listeners run in it, so the email is enqueued only if the invitation exists.
 */
public record AdministratorInvited(UUID userId) implements DomainEvent {

    public AdministratorInvited {
        Objects.requireNonNull(userId, "userId");
    }
}
