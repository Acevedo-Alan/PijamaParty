package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.accounts.domain.PasswordRules;
import com.pijamaparty.store.platform.domain.Actor;
import java.time.Instant;
import java.util.Objects;

/**
 * UC-04 (T-E1-25): the signed-in administrator replaces its password ({@code PUT /api/admin/auth/password}) with the
 * current one and a second-factor code. Every other session of the administrator ends.
 */
public interface ChangeAdministratorPassword {

    Result execute(Command command);

    /**
     * @param code           a code of the authenticator app or a recovery code
     * @param currentSession the id of the session that asks, which stays open
     */
    record Command(Actor actor, String currentPassword, String newPassword, String code, String currentSession) {

        public Command {
            Objects.requireNonNull(actor, "actor");
            Objects.requireNonNull(currentPassword, "currentPassword");
            Objects.requireNonNull(currentSession, "currentSession");
        }

        @Override
        public String toString() {
            return "Command[***]";
        }
    }

    sealed interface Result {

        record Changed() implements Result {}

        /** The administrator's password rules of UC-04. */
        record InvalidPassword(PasswordRules.Violation violation) implements Result {}

        record WrongPassword() implements Result {}

        /** Not a code, a wrong or reused one, or a used recovery code. */
        record InvalidCode() implements Result {}

        /** The sign-in is locked after 5 failures: no code is accepted until then. */
        record Locked(Instant until) implements Result {}

        /** The actor is not the administrator, or its account no longer exists. */
        record NotSignedIn() implements Result {}
    }
}
