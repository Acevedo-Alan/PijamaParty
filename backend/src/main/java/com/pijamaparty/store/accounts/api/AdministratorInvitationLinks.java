package com.pijamaparty.store.accounts.api;

import com.pijamaparty.store.platform.domain.AccessToken.AccountToken;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

/**
 * UC-51 (T-E8-56): a new invitation link for the email about to be sent, so its 24 hours count from the sending; the
 * earlier ones stop working. The account keeps only the token's hash (RNF-29.6). Joins the caller's transaction, which
 * runs as {@code SYSTEM}.
 */
public interface AdministratorInvitationLinks {

    /**
     * @return the recipient and the new token, which only its holder sees: put it in the link and forget it; empty,
     *     issuing nothing, when the invitation was cancelled or already accepted
     */
    Optional<AdministratorInvitationLink> issue(UUID userId);

    /** Personal data (R-05) and a secret: {@code toString()} reveals neither. */
    record AdministratorInvitationLink(String email, String name, AccountToken token) {

        public AdministratorInvitationLink {
            Objects.requireNonNull(email, "email");
            Objects.requireNonNull(name, "name");
            Objects.requireNonNull(token, "token");
        }

        @Override
        public String toString() {
            return "AdministratorInvitationLink[***]";
        }
    }
}
