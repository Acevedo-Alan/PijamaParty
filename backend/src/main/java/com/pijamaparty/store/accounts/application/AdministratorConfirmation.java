package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.accounts.domain.AdministratorTeam;
import com.pijamaparty.store.accounts.domain.SecondFactorCode;
import com.pijamaparty.store.accounts.domain.User;
import com.pijamaparty.store.platform.domain.Actor;
import com.pijamaparty.store.platform.domain.Role;
import com.pijamaparty.store.platform.domain.UserId;
import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import java.util.function.Function;
import org.springframework.stereotype.Component;

/**
 * UC-51: what the four changes of the team share. The administrator confirms with its password and a code, and only then
 * the team changes, with its rows locked and the administrator checked again. Not {@code @Transactional}: the password is
 * checked holding no database connection (RNF-21). A wrong password or code does not count toward the lock of the
 * sign-in, as in the change of password (UC-04).
 */
@Component
class AdministratorConfirmation {

    private final UserSignInStore signIns;
    private final PasswordHasher passwords;
    private final SecondFactorCheck secondFactor;
    private final AdministratorTeams teams;
    private final Clock clock;

    AdministratorConfirmation(UserSignInStore signIns, PasswordHasher passwords, RecoveryCodes recoveryCodes,
                              SecondFactorCipher cipher, TotpVerifier totp, AdministratorTeams teams, Clock clock) {
        this.signIns = signIns;
        this.passwords = passwords;
        this.secondFactor = new SecondFactorCheck(recoveryCodes, cipher, totp);
        this.teams = teams;
        this.clock = clock;
    }

    /** What the administrator typed to confirm: secrets, never logged. */
    record Credentials(String password, String code) {

        @Override
        public String toString() {
            return "Credentials[***]";
        }
    }

    /**
     * @param refusal why the team as it is does not allow the change, if so. Asked twice: before spending the code, and
     *     again with the team locked
     * @param change makes it, with the team locked
     * @param unconfirmed the result for who did not confirm
     */
    <R> R confirmed(Actor actor, Credentials credentials, Function<AdministratorTeam, Optional<R>> refusal,
                    Function<AdministratorTeam, R> change, Function<UnconfirmedAdministrator, R> unconfirmed) {
        if (!actor.is(Role.ADMIN) || actor.userId().isEmpty()) {
            return unconfirmed.apply(new UnconfirmedAdministrator.NotSignedIn());
        }
        UserId id = actor.userId().get();
        Optional<UnconfirmedAdministrator> wrongPassword = checkPassword(id, credentials.password());
        if (wrongPassword.isPresent()) {
            return unconfirmed.apply(wrongPassword.get());
        }
        Optional<R> refused = refusal.apply(teams.team());
        if (refused.isPresent()) {
            return refused.get();
        }
        Optional<SecondFactorCode> code = SecondFactorCode.parse(credentials.code());
        Optional<UnconfirmedAdministrator> wrongCode =
            signIns.withUserLockedForSignIn(id, current -> spendCode(current, code));
        if (wrongCode.isPresent()) {
            return unconfirmed.apply(wrongCode.get());
        }
        return teams.changing(team -> {
            if (!team.hasActive(id)) {
                // Another administrator disabled this one meanwhile.
                return unconfirmed.apply(new UnconfirmedAdministrator.NotSignedIn());
            }
            return refusal.apply(team).orElseGet(() -> change.apply(team));
        });
    }

    private Optional<UnconfirmedAdministrator> checkPassword(UserId id, String password) {
        Optional<User> administrator = signIns.find(id).filter(User::isActiveAdministrator);
        if (administrator.isEmpty()) {
            return Optional.of(new UnconfirmedAdministrator.NotSignedIn());
        }
        if (administrator.get().isLockedAt(clock.instant())) {
            return Optional.of(new UnconfirmedAdministrator.Locked(administrator.get().lockedUntil().orElseThrow()));
        }
        return passwords.matches(password, administrator.get().passwordHash().orElseThrow())
            ? Optional.empty()
            : Optional.of(new UnconfirmedAdministrator.WrongPassword());
    }

    private Optional<UnconfirmedAdministrator> spendCode(Optional<User> current, Optional<SecondFactorCode> code) {
        Instant now = clock.instant();
        Optional<User> administrator = current.filter(User::isActiveAdministrator);
        if (administrator.isEmpty()) {
            return Optional.of(new UnconfirmedAdministrator.NotSignedIn());
        }
        User user = administrator.get();
        if (user.isLockedAt(now)) {
            return Optional.of(new UnconfirmedAdministrator.Locked(user.lockedUntil().orElseThrow()));
        }
        boolean accepted = user.secondFactor().isPresent()
            && code.filter(value -> secondFactor.accepts(user, value, now)).isPresent();
        return accepted ? Optional.empty() : Optional.of(new UnconfirmedAdministrator.InvalidCode());
    }
}
