package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.accounts.domain.AdministratorTeam;
import com.pijamaparty.store.accounts.domain.Email;
import com.pijamaparty.store.accounts.domain.PasswordHash;
import com.pijamaparty.store.accounts.domain.User;
import com.pijamaparty.store.platform.domain.UserId;
import java.time.Instant;
import java.util.function.Function;

/**
 * Outbound port for what an administrator does to the others (UC-51). The implementation runs as the current actor, so
 * the database limits it to that (V51). The writes only work inside {@link #changing}.
 */
public interface AdministratorTeams {

    /** The administrators, the oldest first, in a short transaction of its own. */
    AdministratorTeam team();

    /** Whether a customer has that email, in a short transaction of its own. */
    boolean isOfACustomer(Email email);

    /**
     * Hands the team to {@code change} in one transaction, with the row of every administrator locked, so two changes of
     * the team are made one after the other and the second sees the first.
     */
    <R> R changing(Function<AdministratorTeam, R> change);

    /** @return false, creating nothing, when the email already has an account */
    boolean add(User invited, int place);

    /** Invites again one invited or disabled. */
    void inviteAgain(UserId administrator, int place, Instant now);

    /** The links already sent to one still invited stop working at once, before the new email leaves. */
    void revokeInvitationLinks(UserId invited);

    /** Cancels an invitation. The account of one that never entered disappears; any other is disabled again. */
    void cancelInvitation(AdministratorTeam.Member invited, Instant now);

    /** Disables one: it loses its place, its second factor, its recovery codes and its password. */
    void disable(UserId administrator, PasswordHash unusablePasswordHash, Instant now);
}
