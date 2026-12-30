package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.platform.domain.Actor;
import com.pijamaparty.store.platform.domain.UserId;

/** UC-51: the link stops working and the place is free again. */
public interface CancelAdministratorInvitation {

    Result execute(Command command);

    /** The password, the code and any email are never logged. */
    record Command(Actor actor, UserId administrator, String currentPassword, String code) {

        @Override
        public String toString() {
            return "Command[***]";
        }
    }

    sealed interface Result {

        record Cancelled() implements Result {}

        record NotFound() implements Result {}

        record NotInvited() implements Result {}

        record Unconfirmed(UnconfirmedAdministrator reason) implements Result {}
    }
}
