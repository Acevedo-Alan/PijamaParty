package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.accounts.domain.PasswordRules;

/** UC-51: the invited administrator chooses its password with the link of the email. It does not sign in. */
public interface AcceptAdministratorInvitation {

    Result execute(Command command);

    /** Both are secrets, never logged. */
    record Command(String token, String password) {

        @Override
        public String toString() {
            return "Command[***]";
        }
    }

    sealed interface Result {

        record Accepted() implements Result {}

        /** Unknown, used or expired; it never says which. */
        record InvalidLink() implements Result {}

        /** The link stays unused. */
        record InvalidPassword(PasswordRules.Violation violation) implements Result {}
    }
}
