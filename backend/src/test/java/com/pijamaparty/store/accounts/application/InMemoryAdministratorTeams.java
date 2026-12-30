package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.accounts.domain.AdministratorState;
import com.pijamaparty.store.accounts.domain.AdministratorTeam;
import com.pijamaparty.store.accounts.domain.AdministratorTeam.Member;
import com.pijamaparty.store.accounts.domain.Email;
import com.pijamaparty.store.accounts.domain.PasswordHash;
import com.pijamaparty.store.accounts.domain.User;
import com.pijamaparty.store.accounts.domain.UserRole;
import com.pijamaparty.store.accounts.domain.UserTokenPurpose;
import com.pijamaparty.store.platform.domain.UserId;
import java.time.Instant;
import java.util.Comparator;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;

/** Fake of {@link AdministratorTeams} over an {@link InMemoryUserStore} and the links of an {@link InMemoryUserTokens}. */
public class InMemoryAdministratorTeams implements AdministratorTeams {

    private final InMemoryUserStore users;
    private final InMemoryUserTokens tokens;
    private final Map<UserId, Integer> places = new HashMap<>();

    public InMemoryAdministratorTeams(InMemoryUserStore users, InMemoryUserTokens tokens) {
        this.users = users;
        this.tokens = tokens;
    }

    /** An administrator that is already there. */
    public void arrange(User administrator, int place) {
        users.save(administrator);
        places.put(administrator.id(), place);
    }

    @Override
    public synchronized AdministratorTeam team() {
        return new AdministratorTeam(users.administrators().stream()
            .sorted(Comparator.comparing(User::createdAt))
            .map(user -> new Member(user.id(), user.name(), user.email(), user.administratorState().orElseThrow(),
                user.emailVerified(), Optional.ofNullable(places.get(user.id()))))
            .toList());
    }

    @Override
    public boolean isOfACustomer(Email email) {
        return users.findByEmail(email).filter(user -> user.role() == UserRole.CUSTOMER).isPresent();
    }

    /** Synchronized: the real adapter locks the rows of the administrators. */
    @Override
    public synchronized <R> R changing(Function<AdministratorTeam, R> change) {
        return change.apply(team());
    }

    @Override
    public boolean add(User invited, int place) {
        if (invited.administratorState().filter(AdministratorState.INVITED::equals).isEmpty()) {
            throw new IllegalArgumentException("only an invited administrator is added");
        }
        if (users.findByEmail(invited.email()).isPresent()) {
            return false;
        }
        arrange(invited, place);
        return true;
    }

    @Override
    public void inviteAgain(UserId administrator, int place, Instant now) {
        User user = users.findById(administrator).filter(found -> !found.isActiveAdministrator())
            .orElseThrow(IllegalStateException::new);
        arrange(with(user, user.passwordHash().orElseThrow(), AdministratorState.INVITED, now), place);
    }

    @Override
    public void revokeInvitationLinks(UserId invited) {
        if (!team().member(invited).orElseThrow().is(AdministratorState.INVITED)) {
            throw new IllegalStateException("it is not invited");
        }
        tokens.deleteAll(invited, UserTokenPurpose.ADMIN_INVITATION);
    }

    @Override
    public void cancelInvitation(Member invited, Instant now) {
        User user = users.findById(invited.id())
            .filter(found -> found.administratorState().equals(Optional.of(AdministratorState.INVITED)))
            .orElseThrow(IllegalStateException::new);
        places.remove(invited.id());
        tokens.deleteAll(invited.id(), UserTokenPurpose.ADMIN_INVITATION);
        if (user.emailVerified()) {
            users.save(with(user, user.passwordHash().orElseThrow(), AdministratorState.DISABLED, now));
        } else {
            users.delete(invited.id());
        }
    }

    @Override
    public void disable(UserId administrator, PasswordHash unusablePasswordHash, Instant now) {
        User user = users.findById(administrator).filter(User::isActiveAdministrator)
            .orElseThrow(IllegalStateException::new);
        places.remove(administrator);
        users.save(with(user, unusablePasswordHash, AdministratorState.DISABLED, now));
    }

    private static User with(User user, PasswordHash password, AdministratorState state, Instant now) {
        return User.restore(user.id(), user.email(), user.emailVerified(), password, user.name(), null, UserRole.ADMIN, 0,
            null, null, state, user.createdAt(), now);
    }
}
