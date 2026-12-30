package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.platform.domain.Actor;
import com.pijamaparty.store.platform.domain.UserId;

/** UC-51: creates an administrator as invited and sends it an email with the link to choose its password. */
public interface InviteAdministrator {

    Result execute(Command command);

    /** The password, the code and any email are never logged. */
    record Command(Actor actor, String name, String email, String currentPassword, String code) {

        @Override
        public String toString() {
            return "Command[***]";
        }
    }

    sealed interface Result {

        record Invited(UserId id) implements Result {}

        record InvalidName() implements Result {}

        record InvalidEmail() implements Result {}

        /** Already a customer's: its account does not change. */
        record EmailOfACustomer() implements Result {}

        /** Already an administrator's, in any state. */
        record EmailOfAnAdministrator() implements Result {}

        record LimitReached() implements Result {}

        record Unconfirmed(UnconfirmedAdministrator reason) implements Result {}
    }
}
