package com.pijamaparty.store.notifications.application;

import java.util.Objects;
import java.util.UUID;

/**
 * UC-51 (T-E8-56): an administrator was invited, or its invitation sent again. Enqueued in that transaction, which must
 * exist, as the administrator that invites (V51). One still waiting to be sent is enough: its link is minted when it is sent.
 */
public interface EnqueueAdministratorInvitation {

    Result execute(Command command);

    record Command(UUID userId) {

        public Command {
            Objects.requireNonNull(userId, "userId");
        }
    }

    sealed interface Result {

        /** A new version of the invitation is due at once. */
        record Enqueued(int version) implements Result {}

        /** One has not been attempted yet: it carries a fresh link when sent. */
        record PendingTakesIt() implements Result {}
    }
}
