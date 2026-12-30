package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.platform.domain.Actor;
import com.pijamaparty.store.platform.domain.UserId;

/** UC-51: sends the invitation again, or invites a disabled administrator back; the earlier link stops working. */
public interface InviteAdministratorAgain {

    Result execute(Command command);

    /** The password, the code and any email are never logged. */
    record Command(Actor actor, UserId administrator, String currentPassword, String code) {

        @Override
        public String toString() {
            return "Command[***]";
        }
    }

    sealed interface Result {

        record Invited() implements Result {}

        record NotFound() implements Result {}

        record AlreadyActive() implements Result {}

        record LimitReached() implements Result {}

        record Unconfirmed(UnconfirmedAdministrator reason) implements Result {}
    }
}
