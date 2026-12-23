package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.accounts.domain.SecondFactor;
import com.pijamaparty.store.accounts.domain.SecondFactorCode;
import com.pijamaparty.store.accounts.domain.TotpSecret;
import com.pijamaparty.store.accounts.domain.User;
import java.time.Instant;
import java.util.Optional;
import java.util.OptionalLong;

/**
 * Accepts a second-factor code once (T-E1-16), for the sign-in and the change of password. Runs in the {@code SYSTEM}
 * transaction of {@link UserSignInStore} with the user's row locked, so a code is never spent twice.
 */
final class SecondFactorCheck {

    private final RecoveryCodes recoveryCodes;
    private final SecondFactorCipher cipher;
    private final TotpVerifier totp;

    SecondFactorCheck(RecoveryCodes recoveryCodes, SecondFactorCipher cipher, TotpVerifier totp) {
        this.recoveryCodes = recoveryCodes;
        this.cipher = cipher;
        this.totp = totp;
    }

    /** Whether the code is right, and then it is spent. The user must have a second factor and not be locked. */
    boolean accepts(User user, SecondFactorCode code, Instant now) {
        return switch (code) {
            case SecondFactorCode.Totp digits -> acceptTotp(user, digits, now);
            case SecondFactorCode.Recovery recovery -> acceptRecovery(user, recovery, now);
        };
    }

    private boolean acceptTotp(User user, SecondFactorCode.Totp code, Instant now) {
        SecondFactor secondFactor = user.secondFactor().orElseThrow();
        Optional<TotpSecret> secret = cipher.decrypt(secondFactor.secret());
        if (secret.isEmpty()) {
            // A secret this key cannot read (key changed): nothing can match; a reset enrolls again.
            return false;
        }
        OptionalLong step = totp.matchingStep(secret.get(), code, now);
        return step.isPresent() && user.acceptCodeAt(step.getAsLong(), now) == User.CodeOutcome.ACCEPTED;
    }

    private boolean acceptRecovery(User user, SecondFactorCode.Recovery code, Instant now) {
        if (!recoveryCodes.consume(user.id(), code.hash(), now)) {
            return false;
        }
        user.registerSuccessfulSignIn(now);
        return true;
    }
}
