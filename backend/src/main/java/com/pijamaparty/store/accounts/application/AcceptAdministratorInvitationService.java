package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.accounts.domain.AdministratorState;
import com.pijamaparty.store.accounts.domain.PasswordHash;
import com.pijamaparty.store.accounts.domain.PasswordRules;
import com.pijamaparty.store.accounts.domain.User;
import com.pijamaparty.store.accounts.domain.UserToken;
import com.pijamaparty.store.accounts.domain.UserTokenPurpose;
import com.pijamaparty.store.activity.api.ActivityAction;
import com.pijamaparty.store.platform.domain.AccessToken.AccountToken;
import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import org.springframework.stereotype.Service;

/**
 * Not {@code @Transactional}, as {@link ResetPasswordService}: the password is checked and hashed first, holding no
 * database connection (RNF-21), and the token is used first in its own transaction as {@code SYSTEM}, so the database
 * lets that administrator, and only that one, become active. It never creates an account.
 */
@Service
class AcceptAdministratorInvitationService implements AcceptAdministratorInvitation {

    private final ConsumeUserTokens tokens;
    private final LockUser users;
    private final SaveUser saveUser;
    private final PasswordHasher passwords;
    private final AccountActivity activity;
    private final Clock clock;

    AcceptAdministratorInvitationService(ConsumeUserTokens tokens, LockUser users, SaveUser saveUser,
                                         PasswordHasher passwords, AccountActivity activity, Clock clock) {
        this.tokens = tokens;
        this.users = users;
        this.saveUser = saveUser;
        this.passwords = passwords;
        this.activity = activity;
        this.clock = clock;
    }

    @Override
    public Result execute(Command command) {
        // Before looking at the link, so the answer to a bad password says nothing about it either.
        Optional<PasswordRules.Violation> violation = PasswordRules.check(command.password());
        if (violation.isPresent()) {
            return new Result.InvalidPassword(violation.get());
        }
        if (!LinkTokens.isWellFormed(command.token())) {
            return new Result.InvalidLink();
        }
        PasswordHash password = passwords.hash(command.password());
        return tokens.consuming(new AccountToken(command.token()), found -> accept(found, password));
    }

    private Result accept(Optional<UserToken> found, PasswordHash password) {
        Instant now = clock.instant();
        if (found.isEmpty() || !found.get().use(UserTokenPurpose.ADMIN_INVITATION, now)) {
            return new Result.InvalidLink();
        }
        Optional<User> invited = users.lock(found.get().userId())
            .filter(user -> user.administratorState().equals(Optional.of(AdministratorState.INVITED)));
        if (invited.isEmpty()) {
            return new Result.InvalidLink();
        }
        tokens.markUsed(found.get());
        User administrator = invited.get();
        administrator.acceptInvitation(password, now);
        saveUser.save(administrator);
        activity.record(AdministratorEntries.entry(administrator.id(),
            ActivityAction.ADMINISTRATOR_INVITATION_ACCEPTED));
        return new Result.Accepted();
    }
}
