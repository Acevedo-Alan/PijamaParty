package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.accounts.domain.AdministratorTeam;
import com.pijamaparty.store.platform.domain.Actor;

/** UC-51: who can enter the back office, and in which state. */
public interface ListAdministrators {

    Result execute(Actor actor);

    sealed interface Result {

        record Listed(AdministratorTeam team) implements Result {}

        record Forbidden() implements Result {}
    }
}
