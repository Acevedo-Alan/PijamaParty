package com.pijamaparty.store.accounts.application;

import java.time.Instant;

/** UC-51: why a change of the administrators was not confirmed; nothing changed. */
public sealed interface UnconfirmedAdministrator {

    record WrongPassword() implements UnconfirmedAdministrator {}

    /** Wrong, already used, or not a code. */
    record InvalidCode() implements UnconfirmedAdministrator {}

    record Locked(Instant until) implements UnconfirmedAdministrator {}

    record NotSignedIn() implements UnconfirmedAdministrator {}
}
