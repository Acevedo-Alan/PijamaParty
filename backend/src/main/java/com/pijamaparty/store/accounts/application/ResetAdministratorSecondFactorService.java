package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.accounts.domain.Email;
import com.pijamaparty.store.accounts.domain.User;
import java.time.Clock;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Runs at startup as {@code SYSTEM} (the caller binds it), like the creation of the first administrator. */
@Service
class ResetAdministratorSecondFactorService implements ResetAdministratorSecondFactor {

    private final LoadUser loadUser;
    private final SaveUser saveUser;
    private final RecoveryCodes recoveryCodes;
    private final Clock clock;

    ResetAdministratorSecondFactorService(LoadUser loadUser, SaveUser saveUser, RecoveryCodes recoveryCodes,
                                          Clock clock) {
        this.loadUser = loadUser;
        this.saveUser = saveUser;
        this.recoveryCodes = recoveryCodes;
        this.clock = clock;
    }

    @Override
    @Transactional
    public Result execute(String email) {
        List<User> administrators = loadUser.findActiveAdministrators();
        if (email != null && !email.isBlank()) {
            Optional<Email> wanted = Email.parse(email);
            return administrators.stream()
                .filter(user -> wanted.equals(Optional.of(user.email())))
                .findFirst()
                .map(this::reset)
                .orElseGet(Result.UnknownAdministrator::new);
        }
        if (administrators.size() > 1) {
            return new Result.EmailNeeded();
        }
        return administrators.stream().findFirst().map(this::reset).orElseGet(Result.NothingToReset::new);
    }

    private Result reset(User user) {
        if (user.secondFactor().isEmpty()) {
            return new Result.NothingToReset();
        }
        user.resetSecondFactor(clock.instant());
        saveUser.save(user);
        recoveryCodes.deleteAll(user.id());
        return new Result.Reset();
    }
}
