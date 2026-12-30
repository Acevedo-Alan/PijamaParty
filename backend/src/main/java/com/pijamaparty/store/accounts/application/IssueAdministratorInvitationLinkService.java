package com.pijamaparty.store.accounts.application;

import com.pijamaparty.store.accounts.api.AdministratorInvitationLinks;
import com.pijamaparty.store.accounts.domain.AdministratorState;
import com.pijamaparty.store.accounts.domain.User;
import com.pijamaparty.store.accounts.domain.UserToken;
import com.pijamaparty.store.accounts.domain.UserTokenPurpose;
import com.pijamaparty.store.platform.application.IdGenerator;
import com.pijamaparty.store.platform.application.TokenGenerator;
import com.pijamaparty.store.platform.domain.AccessToken.AccountToken;
import com.pijamaparty.store.platform.domain.UserId;
import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * UC-51 (T-E8-56): mints the token of an invitation about to be sent. Only its hash is kept (RNF-29.6). The row of the
 * administrator is locked, so an invitation cancelled at the same moment leaves no link that works.
 */
@Service
class IssueAdministratorInvitationLinkService implements AdministratorInvitationLinks {

    private final LockUser users;
    private final IssueUserTokens userTokens;
    private final InvalidateUserTokens olderLinks;
    private final TokenGenerator tokens;
    private final IdGenerator ids;
    private final Clock clock;

    IssueAdministratorInvitationLinkService(LockUser users, IssueUserTokens userTokens,
                                            InvalidateUserTokens olderLinks, TokenGenerator tokens, IdGenerator ids,
                                            Clock clock) {
        this.users = users;
        this.userTokens = userTokens;
        this.olderLinks = olderLinks;
        this.tokens = tokens;
        this.ids = ids;
        this.clock = clock;
    }

    @Override
    @Transactional
    public Optional<AdministratorInvitationLink> issue(UUID userId) {
        Optional<User> invited = users.lock(UserId.of(userId))
            .filter(user -> user.administratorState().equals(Optional.of(AdministratorState.INVITED)));
        if (invited.isEmpty()) {
            return Optional.empty();
        }
        Instant now = clock.instant();
        var token = new AccountToken(tokens.newToken());
        olderLinks.invalidateUnused(invited.get().id(), UserTokenPurpose.ADMIN_INVITATION, now);
        userTokens.add(UserToken.issue(ids.newId(), invited.get().id(), UserTokenPurpose.ADMIN_INVITATION,
            token.hash(), now));
        return Optional.of(new AdministratorInvitationLink(invited.get().email().value(), invited.get().name(), token));
    }
}
