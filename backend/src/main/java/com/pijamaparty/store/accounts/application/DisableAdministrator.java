package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.platform.domain.Actor;
import com.pijamaparty.store.platform.domain.UserId;

/** UC-51: the administrator is signed out everywhere and can no longer enter. Nobody disables itself. */
public interface DisableAdministrator {

    Result execute(Command command);

    /** The password, the code and any email are never logged. */
    record Command(Actor actor, UserId administrator, String currentPassword, String code) {

        @Override
        public String toString() {
            return "Command[***]";
        }
    }

    sealed interface Result {

        record Disabled() implements Result {}

        record NotFound() implements Result {}

        record NotActive() implements Result {}

        record OwnAccount() implements Result {}

        record Unconfirmed(UnconfirmedAdministrator reason) implements Result {}
    }
}
