package com.pijamaparty.store.notifications.adapter.in.event;

import com.pijamaparty.store.accounts.api.AdministratorInvited;
import com.pijamaparty.store.notifications.application.EnqueueAdministratorInvitation;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * UC-51 (T-E8-56): an administrator was invited. A plain (synchronous) listener, so the email is enqueued in the
 * transaction of the invitation, as the administrator that invites, and commits or rolls back with it (RNF-23).
 */
@Component
class AdministratorInvitedListener {

    private final EnqueueAdministratorInvitation enqueueInvitation;

    AdministratorInvitedListener(EnqueueAdministratorInvitation enqueueInvitation) {
        this.enqueueInvitation = enqueueInvitation;
    }

    @EventListener
    void on(AdministratorInvited event) {
        enqueueInvitation.execute(new EnqueueAdministratorInvitation.Command(event.userId()));
    }
}
