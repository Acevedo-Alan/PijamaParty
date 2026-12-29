package com.pijamaparty.store.catalog.application;

import com.pijamaparty.store.platform.domain.Actor;

/** UC-32: the "Adultos" card goes back to the store's own photo. Doing it again changes nothing. */
public interface RestoreAdultsPhoto {

    Result execute(Command command);

    record Command(Actor actor) {}

    sealed interface Result {

        record Restored() implements Result {}

        record Forbidden() implements Result {}
    }
}
