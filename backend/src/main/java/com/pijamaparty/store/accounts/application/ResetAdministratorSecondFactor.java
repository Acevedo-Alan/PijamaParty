package com.pijamaparty.store.accounts.application;

/**
 * UC-04 (T-E1-16): an administrator lost both the phone and the recovery codes. Run at startup as {@code SYSTEM}
 * when the deployment asks for it; deletes the second factor and the recovery codes, so the next sign-in enrolls.
 * With more than one administrator the deployment says which (T-E8-56); in doubt, nothing is deleted.
 */
public interface ResetAdministratorSecondFactor {

    /** @param email of the administrator that lost them; empty or null when the deployment gives none */
    Result execute(String email);

    sealed interface Result {

        record Reset() implements Result {}

        /** Nothing to reset: no active administrator, or it has no second factor. */
        record NothingToReset() implements Result {}

        /** Several active administrators and no email: nothing was deleted. */
        record EmailNeeded() implements Result {}

        /** The email is not of an active administrator: nothing was deleted. */
        record UnknownAdministrator() implements Result {}
    }
}
