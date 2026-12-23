package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.accounts.domain.PasswordHash;
import com.pijamaparty.store.accounts.domain.PasswordRules;
import com.pijamaparty.store.accounts.domain.SecondFactorCode;
import com.pijamaparty.store.accounts.domain.User;
import com.pijamaparty.store.accounts.domain.UserRole;
import com.pijamaparty.store.activity.api.ActivityAction;
import com.pijamaparty.store.platform.domain.Role;
import com.pijamaparty.store.platform.domain.UserId;
import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import org.springframework.stereotype.Service;

/**
 * Not {@code @Transactional}: the passwords are checked and hashed first, holding no database connection (RNF-21).
 * The code is then spent in the {@code SYSTEM} transaction of {@link UserSignInStore}, as in the sign-in, and only
 * after that {@link AdministratorPasswordChanges} stores the password as the administrator itself. A wrong password or
 * code does not count toward the lock of the sign-in: a stolen session cannot lock the owner out (the rate limit slows
 * its guesses).
 */
@Service
class ChangeAdministratorPasswordService implements ChangeAdministratorPassword {

    private final UserSignInStore signIns;
    private final SecondFactorCheck secondFactor;
    private final PasswordHasher passwords;
    private final AdministratorPasswordChanges changes;
    private final AccountActivity activity;
    private final EndOtherUserSessions sessions;
    private final Clock clock;

    ChangeAdministratorPasswordService(UserSignInStore signIns, RecoveryCodes recoveryCodes,
                                       SecondFactorCipher cipher, TotpVerifier totp, PasswordHasher passwords,
                                       AdministratorPasswordChanges changes, AccountActivity activity,
                                       EndOtherUserSessions sessions, Clock clock) {
        this.signIns = signIns;
        this.secondFactor = new SecondFactorCheck(recoveryCodes, cipher, totp);
        this.passwords = passwords;
        this.changes = changes;
        this.activity = activity;
        this.sessions = sessions;
        this.clock = clock;
    }

    @Override
    public Result execute(Command command) {
        if (!command.actor().is(Role.ADMIN) || command.actor().userId().isEmpty()) {
            return new Result.NotSignedIn();
        }
        Optional<PasswordRules.Violation> violation = PasswordRules.check(command.newPassword());
        if (violation.isPresent()) {
            return new Result.InvalidPassword(violation.get());
        }
        UserId id = command.actor().userId().get();
        Optional<User> administrator = signIns.find(id).filter(ChangeAdministratorPasswordService::isAdministrator);
        if (administrator.isEmpty()) {
            return new Result.NotSignedIn();
        }
        if (administrator.get().isLockedAt(clock.instant())) {
            return new Result.Locked(administrator.get().lockedUntil().orElseThrow());
        }
        PasswordHash checked = administrator.get().passwordHash().orElseThrow();
        if (!passwords.matches(command.currentPassword(), checked)) {
            return new Result.WrongPassword();
        }
        PasswordHash replacement = passwords.hash(command.newPassword());
        Optional<SecondFactorCode> code = SecondFactorCode.parse(command.code());
        Optional<Result> refusal = signIns.withUserLockedForSignIn(id, user -> spendCode(user, code));
        if (refusal.isPresent()) {
            return refusal.get();
        }
        Result result = changes.changing(id, user -> replace(user, checked, replacement));
        if (result instanceof Result.Changed) {
            sessions.endOthers(id, command.currentSession());
        }
        return result;
    }

    /** @return why the code does not serve; empty when it was right and is now spent */
    private Optional<Result> spendCode(Optional<User> current, Optional<SecondFactorCode> code) {
        Instant now = clock.instant();
        Optional<User> administrator = current.filter(ChangeAdministratorPasswordService::isAdministrator);
        if (administrator.isEmpty()) {
            return Optional.of(new Result.NotSignedIn());
        }
        User user = administrator.get();
        if (user.isLockedAt(now)) {
            return Optional.of(new Result.Locked(user.lockedUntil().orElseThrow()));
        }
        boolean accepted = user.secondFactor().isPresent()
            && code.filter(value -> secondFactor.accepts(user, value, now)).isPresent();
        return accepted ? Optional.empty() : Optional.of(new Result.InvalidCode());
    }

    private Result replace(Optional<User> current, PasswordHash checked, PasswordHash replacement) {
        Optional<User> administrator = current.filter(ChangeAdministratorPasswordService::isAdministrator);
        if (administrator.isEmpty()) {
            return new Result.NotSignedIn();
        }
        User user = administrator.get();
        if (!user.passwordHash().equals(Optional.of(checked))) {
            // Another session changed it since it was checked: the password typed is no longer the current one.
            return new Result.WrongPassword();
        }
        user.changePassword(replacement, clock.instant());
        activity.record(AdministratorEntries.entry(user.id(), ActivityAction.ADMIN_PASSWORD_CHANGED));
        return new Result.Changed();
    }

    private static boolean isAdministrator(User user) {
        return user.role() == UserRole.ADMIN;
    }
}
